import { createHash, randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { bounded, Problem } from '@/lib/server/sarvam';
import {
  MAX_PDF_BYTES,
  ROOM_ATTACHMENTS_BUCKET,
  buildAttachmentStoragePath,
  canMemberPost,
  isRoomsEnabled,
  toAttachmentSummary,
  validateAttachmentUpload,
} from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MULTIPART_BYTES = MAX_PDF_BYTES + 262144;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  if (!isRoomsEnabled()) {
    return NextResponse.json(
      { error: 'Live Rooms are disabled pending pilot sign-off.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const { roomId } = await context.params;
  if (!UUID_RE.test(roomId)) {
    return NextResponse.json({ error: 'Invalid room ID.' }, { status: 400, headers: NO_STORE });
  }

  const auth = await getVerifiedServerUser();
  if (!auth.configured || !auth.user) {
    return NextResponse.json(
      { error: 'Verified account session required.' },
      { status: 401, headers: NO_STORE },
    );
  }

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return NextResponse.json(
      { error: 'Expected multipart form upload.' },
      { status: 400, headers: NO_STORE },
    );
  }

  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
    return NextResponse.json(
      { error: 'File exceeds the 15 MB upload limit.' },
      { status: 413, headers: NO_STORE },
    );
  }

  let form: FormData;
  try {
    const rawBlob = await bounded(request, MAX_MULTIPART_BYTES);
    form = await new Response(rawBlob, { headers: { 'content-type': contentType } }).formData();
  } catch (error) {
    if (error instanceof Problem && error.status === 413) {
      return NextResponse.json(
        { error: 'File exceeds the 15 MB upload limit.' },
        { status: 413, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { error: 'Expected multipart form upload.' },
      { status: 400, headers: NO_STORE },
    );
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Missing file field.' }, { status: 400, headers: NO_STORE });
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: 'File exceeds the 15 MB upload limit.' },
      { status: 413, headers: NO_STORE },
    );
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const validated = validateAttachmentUpload({
    filename: file.name,
    declaredMime: file.type,
    bytes: buffer,
  });

  if (!validated.ok) {
    return NextResponse.json(
      { error: validated.reason },
      { status: validated.status, headers: NO_STORE },
    );
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Rooms storage unavailable.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const [eligRes, memberRes, roomRes] = await Promise.all([
    client
      .from('room_eligibility')
      .select('is_adult_verified, revoked_at')
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client
      .from('room_memberships')
      .select('status, muted_until')
      .eq('room_id', roomId)
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client.from('rooms').select('archived').eq('id', roomId).maybeSingle(),
  ]);

  if (!memberRes.data || !roomRes.data || roomRes.data.archived) {
    return NextResponse.json(
      { error: 'Active room membership required.' },
      { status: 403, headers: NO_STORE },
    );
  }

  const gate = canMemberPost({
    isAdultVerified: Boolean(eligRes.data?.is_adult_verified),
    revokedAt: eligRes.data?.revoked_at,
    status: memberRes.data.status,
    mutedUntil: memberRes.data.muted_until,
  });
  if (!gate.allowed) {
    return NextResponse.json({ error: gate.reason }, { status: gate.status, headers: NO_STORE });
  }

  const attachmentId = randomUUID();
  const storagePath = buildAttachmentStoragePath({
    roomId,
    uploaderId: auth.user.id,
    attachmentId,
    extension: validated.value.extension,
  });
  const sha256 = createHash('sha256').update(buffer).digest('hex');

  const { error: uploadErr } = await client.storage
    .from(ROOM_ATTACHMENTS_BUCKET)
    .upload(storagePath, buffer, {
      contentType: validated.value.mimeType,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: 'Could not store attachment securely.' },
      { status: 502, headers: NO_STORE },
    );
  }

  const { data: row, error: rowErr } = await client
    .from('room_attachments')
    .insert({
      id: attachmentId,
      room_id: roomId,
      message_id: null,
      uploader_id: auth.user.id,
      kind: validated.value.kind,
      mime_type: validated.value.mimeType,
      original_filename: validated.value.safeFilename,
      storage_path: storagePath,
      byte_size: validated.value.byteSize,
      sha256,
    })
    .select('id, room_id, message_id, kind, mime_type, original_filename, byte_size, created_at')
    .single();

  if (rowErr || !row) {
    await client.storage.from(ROOM_ATTACHMENTS_BUCKET).remove([storagePath]).catch(() => {});
    return NextResponse.json(
      { error: 'Could not record attachment metadata.' },
      { status: 403, headers: NO_STORE },
    );
  }

  return NextResponse.json(
    { attachment: toAttachmentSummary(row) },
    { status: 201, headers: NO_STORE },
  );
}
