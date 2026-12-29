import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import { isRoomsEnabled } from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cursorSchema = z
  .object({
    messageId: z.string().uuid(),
    serverTimestamp: z.string().refine((v) => Number.isFinite(Date.parse(v)), 'Invalid timestamp.'),
  })
  .strict();

export async function PATCH(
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
    rawBody = await readBoundedJson(request, 4096);
  } catch (error) {
    const status = error instanceof Problem ? error.status : 400;
    return NextResponse.json(
      { error: status === 413 ? 'Request payload too large.' : 'Invalid JSON payload.' },
      { status, headers: NO_STORE },
    );
  }

  const parsed = cursorSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid cursor.' },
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

  const { error } = await client.from('room_read_cursors').upsert(
    {
      room_id: roomId,
      user_id: auth.user.id,
      last_message_id: parsed.data.messageId,
      last_server_timestamp: parsed.data.serverTimestamp,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'room_id,user_id' },
  );

  if (error) {
    return NextResponse.json(
      { error: 'Could not update read position.' },
      { status: 403, headers: NO_STORE },
    );
  }

  return NextResponse.json({ ok: true, roomId, ...parsed.data }, { status: 200, headers: NO_STORE });
}
