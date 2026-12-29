import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import { isRoomsEnabled } from '@/lib/rooms-transport';
import { validateModerationIntent } from '@/lib/integration/rooms-pilot';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    rawBody = await readBoundedJson(request, 16384);
  } catch (error) {
    const status = error instanceof Problem ? error.status : 400;
    return NextResponse.json(
      { error: status === 413 ? 'Request payload too large.' : 'Invalid JSON payload.' },
      { status, headers: NO_STORE },
    );
  }

  const validated = validateModerationIntent(rawBody);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.reason }, { status: 400, headers: NO_STORE });
  }

  if (validated.value.roomId !== roomId) {
    return NextResponse.json({ error: 'Room ID mismatch.' }, { status: 400, headers: NO_STORE });
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Moderation service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  // Always enforce verified adult status + active moderator role server-side.
  const [eligRes, memberRes] = await Promise.all([
    client
      .from('room_eligibility')
      .select('is_adult_verified, revoked_at')
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client
      .from('room_memberships')
      .select('role, status')
      .eq('room_id', roomId)
      .eq('user_id', auth.user.id)
      .maybeSingle(),
  ]);

  if (
    !eligRes.data?.is_adult_verified ||
    eligRes.data.revoked_at ||
    memberRes.data?.role !== 'moderator' ||
    memberRes.data.status !== 'active'
  ) {
    return NextResponse.json(
      { error: 'Active verified-adult moderator role required.' },
      { status: 403, headers: NO_STORE },
    );
  }

  const intent = validated.value;
  if (intent.action !== 'set_slow_mode') {
    return NextResponse.json(
      {
        error: `Moderation action "${intent.action}" is not yet implemented on the server.`,
        action: intent.action,
        implemented: false,
      },
      { status: 501, headers: NO_STORE },
    );
  }

  if (typeof intent.durationSeconds !== 'number') {
    return NextResponse.json(
      { error: 'Slow mode duration is required.' },
      { status: 400, headers: NO_STORE },
    );
  }

  const clamped = Math.min(300, Math.max(0, intent.durationSeconds));
  const { error } = await client
    .from('rooms')
    .update({ slow_mode_seconds: clamped })
    .eq('id', roomId);
  if (error) {
    return NextResponse.json({ error: 'Could not update slow mode.' }, { status: 403, headers: NO_STORE });
  }

  const { error: auditErr } = await client.from('room_audit_log').insert({
    room_id: roomId,
    actor_id: auth.user.id,
    action: intent.action,
    target_id: roomId,
  });

  if (auditErr) {
    return NextResponse.json({ error: 'Could not record moderation audit entry.' }, { status: 500, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      ok: true,
      action: intent.action,
      roomId,
      clientActionId: intent.clientActionId,
    },
    { status: 200, headers: NO_STORE },
  );
}
