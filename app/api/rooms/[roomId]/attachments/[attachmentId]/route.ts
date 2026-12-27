import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { ROOM_ATTACHMENTS_BUCKET, isRoomsEnabled } from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNED_URL_TTL_SECONDS = 120;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ roomId: string; attachmentId: string }> },
) {
  if (!isRoomsEnabled()) {
    return NextResponse.json(
      { error: 'Live Rooms are disabled pending pilot sign-off.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const { roomId, attachmentId } = await context.params;
  if (!UUID_RE.test(roomId) || !UUID_RE.test(attachmentId)) {
    return NextResponse.json({ error: 'Invalid identifier.' }, { status: 400, headers: NO_STORE });
  }

  const auth = await getVerifiedServerUser();
  if (!auth.configured || !auth.user) {
    return NextResponse.json(
      { error: 'Verified account session required.' },
      { status: 401, headers: NO_STORE },
    );
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Rooms storage unavailable.' },
      { status: 503, headers: NO_STORE },
    );
  }

  // RLS guarantees only active verified-adult members (not blocked) can read the metadata row.
  const { data: att, error } = await client
    .from('room_attachments')
    .select('storage_path, original_filename, mime_type, kind')
    .eq('id', attachmentId)
    .eq('room_id', roomId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !att) {
    return NextResponse.json(
      { error: 'Attachment unavailable or access denied.' },
      { status: 404, headers: NO_STORE },
    );
  }

  const isDownload = request.nextUrl.searchParams.get('download') === '1';
  const { data: signed, error: signErr } = await client.storage
    .from(ROOM_ATTACHMENTS_BUCKET)
    .createSignedUrl(att.storage_path, SIGNED_URL_TTL_SECONDS, {
      ...(isDownload ? { download: att.original_filename } : {}),
    });

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: 'Could not issue signed download URL.' },
      { status: 502, headers: NO_STORE },
    );
  }

  if (request.nextUrl.searchParams.get('format') === 'json') {
    return NextResponse.json(
      { url: signed.signedUrl, expiresInSeconds: SIGNED_URL_TTL_SECONDS },
      { status: 200, headers: NO_STORE },
    );
  }

  const response = NextResponse.redirect(signed.signedUrl, 302);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}
