import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import {
  buildInvalidationPayload,
  canMemberPost,
  isRoomsEnabled,
  privateRoomChannelName,
  roomMessageInputSchema,
  toAttachmentSummary,
  toPersistedRoomMessage,
  type AllowedAttachmentMime,
  type AttachmentKind,
  type RoomAttachmentSummary,
} from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AttachmentRow = {
  id: string;
  room_id: string;
  message_id: string | null;
  kind: AttachmentKind;
  mime_type: AllowedAttachmentMime;
  original_filename: string;
  byte_size: number;
  created_at: string;
};

export async function GET(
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

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Rooms service unavailable.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const url = request.nextUrl;
  const before = url.searchParams.get('before');
  const limitParam = Number(url.searchParams.get('limit') ?? '50');
  const limit = Number.isInteger(limitParam) ? Math.min(100, Math.max(1, limitParam)) : 50;

  let query = client
    .from('room_messages')
    .select(
      'id, room_id, author_id, alias, body, server_timestamp, reply_to_id, client_send_id, deleted_at, has_attachments',
    )
    .eq('room_id', roomId)
    .order('server_timestamp', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  if (before && Number.isFinite(Date.parse(before))) {
    query = query.lt('server_timestamp', before);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json(
      { error: 'Not authorized for this room.' },
      { status: 403, headers: NO_STORE },
    );
  }

  const rows = data ?? [];
  const hasOlder = rows.length > limit;
  const pageRows = hasOlder ? rows.slice(0, limit) : rows;

  const messageIdsWithAttachments = pageRows
    .filter((row) => row.has_attachments && !row.deleted_at)
    .map((row) => row.id);

  const attachmentsByMessage = new Map<string, RoomAttachmentSummary[]>();
  if (messageIdsWithAttachments.length > 0) {
    const { data: attRows } = await client
      .from('room_attachments')
      .select('id, room_id, message_id, kind, mime_type, original_filename, byte_size, created_at')
      .eq('room_id', roomId)
      .in('message_id', messageIdsWithAttachments)
      .is('deleted_at', null);

    for (const row of (attRows ?? []) as AttachmentRow[]) {
      if (!row.message_id) continue;
      const list = attachmentsByMessage.get(row.message_id) ?? [];
      list.push(toAttachmentSummary(row));
      attachmentsByMessage.set(row.message_id, list);
    }
  }

  return NextResponse.json(
    {
      channel: privateRoomChannelName(roomId),
      hasOlder,
      messages: pageRows.map((row) => ({
        ...toPersistedRoomMessage(row),
        attachments: attachmentsByMessage.get(row.id) ?? [],
      })),
    },
    { status: 200, headers: NO_STORE },
  );
}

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

  let rawBody: unknown;
  try {
    rawBody = await readBoundedJson(request, 32768);
  } catch (error) {
    const status = error instanceof Problem ? error.status : 400;
    return NextResponse.json(
      { error: status === 413 ? 'Request payload too large.' : 'Invalid JSON payload.' },
      { status, headers: NO_STORE },
    );
  }

  const parsed = roomMessageInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid message.' },
      { status: 400, headers: NO_STORE },
    );
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json(
      { error: 'Rooms service unavailable.' },
      { status: 503, headers: NO_STORE },
    );
  }

  // Re-check eligibility, active membership, mute, and slow-mode server-side.
  const [eligRes, memberRes, roomRes, latestRes] = await Promise.all([
    client
      .from('room_eligibility')
      .select('is_adult_verified, revoked_at')
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client
      .from('room_memberships')
      .select('alias, status, muted_until')
      .eq('room_id', roomId)
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client.from('rooms').select('slow_mode_seconds, archived').eq('id', roomId).maybeSingle(),
    client
      .from('room_messages')
      .select(
        'id, room_id, author_id, alias, body, server_timestamp, reply_to_id, client_send_id, deleted_at',
      )
      .eq('room_id', roomId)
      .eq('author_id', auth.user.id)
      .order('server_timestamp', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!memberRes.data || !roomRes.data || roomRes.data.archived) {
    return NextResponse.json(
      { error: 'Active room membership required.' },
      { status: 403, headers: NO_STORE },
    );
  }

  // Idempotent retry: if clientSendId already persisted, return the existing row safely.
  const existingRes = await client
    .from('room_messages')
    .select(
      'id, room_id, author_id, alias, body, server_timestamp, reply_to_id, client_send_id, deleted_at',
    )
    .eq('room_id', roomId)
    .eq('author_id', auth.user.id)
    .eq('client_send_id', parsed.data.clientSendId)
    .maybeSingle();

  if (existingRes.data) {
    return NextResponse.json(
      { message: toPersistedRoomMessage(existingRes.data), duplicate: true },
      { status: 200, headers: NO_STORE },
    );
  }

  const gate = canMemberPost({
    isAdultVerified: Boolean(eligRes.data?.is_adult_verified),
    revokedAt: eligRes.data?.revoked_at,
    status: memberRes.data.status,
    mutedUntil: memberRes.data.muted_until,
    slowModeSeconds: roomRes.data.slow_mode_seconds,
    lastPostAtMs: latestRes.data ? Date.parse(latestRes.data.server_timestamp) : null,
  });

  if (!gate.allowed) {
    return NextResponse.json({ error: gate.reason }, { status: gate.status, headers: NO_STORE });
  }

  const attachmentIds = parsed.data.attachmentIds ?? [];
  let verifiedAttachments: AttachmentRow[] = [];

  if (attachmentIds.length > 0) {
    const { data: attRows, error: attErr } = await client
      .from('room_attachments')
      .select('id, room_id, message_id, kind, mime_type, original_filename, byte_size, created_at')
      .eq('room_id', roomId)
      .eq('uploader_id', auth.user.id)
      .is('message_id', null)
      .is('deleted_at', null)
      .in('id', attachmentIds);

    if (attErr || !attRows || attRows.length !== attachmentIds.length) {
      return NextResponse.json(
        { error: 'One or more attachments are invalid, expired, or already used.' },
        { status: 400, headers: NO_STORE },
      );
    }
    verifiedAttachments = attRows as AttachmentRow[];
  }

  const { data: inserted, error: insertError } = await client
    .from('room_messages')
    .insert({
      room_id: roomId,
      author_id: auth.user.id,
      alias: memberRes.data.alias,
      body: parsed.data.body,
      reply_to_id: parsed.data.replyToId ?? null,
      client_send_id: parsed.data.clientSendId,
      has_attachments: verifiedAttachments.length > 0,
    })
    .select(
      'id, room_id, author_id, alias, body, server_timestamp, reply_to_id, client_send_id, deleted_at',
    )
    .single();

  if (insertError || !inserted) {
    return NextResponse.json(
      { error: 'Could not send message.' },
      { status: 403, headers: NO_STORE },
    );
  }

  let linkedSummaries: RoomAttachmentSummary[] = [];
  if (verifiedAttachments.length > 0) {
    const { data: linked } = await client
      .from('room_attachments')
      .update({ message_id: inserted.id })
      .eq('room_id', roomId)
      .eq('uploader_id', auth.user.id)
      .is('message_id', null)
      .in('id', attachmentIds)
      .select('id, room_id, message_id, kind, mime_type, original_filename, byte_size, created_at');

    linkedSummaries = ((linked ?? verifiedAttachments) as AttachmentRow[]).map(toAttachmentSummary);
  }

  const invalidation = buildInvalidationPayload({
    eventId: randomUUID(),
    roomId,
    messageId: inserted.id,
    kind: 'created',
  });

  return NextResponse.json(
    {
      message: {
        ...toPersistedRoomMessage(inserted),
        attachments: linkedSummaries,
      },
      duplicate: false,
      invalidation,
    },
    { status: 201, headers: NO_STORE },
  );
}
