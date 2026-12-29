import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import { isRoomsEnabled } from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const reportSchema = z
  .object({
    messageId: z.string().uuid().optional(),
    reason: z.string().trim().min(3).max(120),
    note: z.string().trim().max(350).optional(),
  })
  .strict();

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
    rawBody = await readBoundedJson(request, 8192);
  } catch (error) {
    const status = error instanceof Problem ? error.status : 400;
    return NextResponse.json(
      { error: status === 413 ? 'Request payload too large.' : 'Invalid JSON payload.' },
      { status, headers: NO_STORE },
    );
  }

  const parsed = reportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid report payload.' },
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

  const combinedReason = parsed.data.note
    ? `${parsed.data.reason}: ${parsed.data.note}`.slice(0, 500)
    : parsed.data.reason;

  const { error } = await client.from('room_reports').insert({
    room_id: roomId,
    message_id: parsed.data.messageId ?? null,
    reporter_id: auth.user.id,
    reason: combinedReason,
    status: 'open',
  });

  if (error) {
    return NextResponse.json(
      { error: 'Could not submit report.' },
      { status: 403, headers: NO_STORE },
    );
  }

  return NextResponse.json({ ok: true, roomId }, { status: 201, headers: NO_STORE });
}
