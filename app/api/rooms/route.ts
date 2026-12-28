import { NextResponse } from 'next/server';
import { getVerifiedServerUser, createSupabaseServerClient } from '@/lib/supabase/server';
import { isRoomsEnabled, resolveAssignedRoomSpec } from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export async function GET() {
  if (!isRoomsEnabled()) {
    return NextResponse.json(
      { error: 'Live Rooms are disabled pending pilot sign-off.' },
      { status: 503, headers: NO_STORE },
    );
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

  const [eligRes, pathsRes, membershipsRes, cursorsRes] = await Promise.all([
    client
      .from('room_eligibility')
      .select('is_adult_verified, revoked_at')
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client
      .from('learning_paths')
      .select('role, steps, position')
      .eq('user_id', auth.user.id)
      .order('position', { ascending: true })
      .limit(1),
    client
      .from('room_memberships')
      .select('room_id, alias, role, status, muted_until')
      .eq('user_id', auth.user.id)
      .in('status', ['active', 'banned']),
    client
      .from('room_read_cursors')
      .select('room_id, last_message_id, last_server_timestamp')
      .eq('user_id', auth.user.id),
  ]);

  const adultEligible = Boolean(eligRes.data?.is_adult_verified && !eligRes.data?.revoked_at);
  const primary = pathsRes.data?.[0];

  if (!primary) {
    return NextResponse.json(
      {
        status: 'no_track',
        rooms: [],
        assignedRoom: null,
        adultEligible,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  const spec = resolveAssignedRoomSpec({
    role: String(primary.role),
    steps: Array.isArray(primary.steps) ? primary.steps.map(String) : [],
  });

  if (spec.audience === 'school_cohort') {
    return NextResponse.json(
      {
        status: 'school_track',
        trackLabel: spec.label,
        expectedRoomTitle: spec.title,
        rooms: [],
        assignedRoom: null,
        adultEligible: false,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  if (eligRes.data?.revoked_at) {
    return NextResponse.json(
      {
        status: 'ineligible',
        trackLabel: spec.label,
        expectedRoomTitle: spec.title,
        rooms: [],
        assignedRoom: null,
        adultEligible: false,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  if (!adultEligible) {
    return NextResponse.json(
      {
        status: 'needs_sync',
        trackLabel: spec.label,
        expectedRoomTitle: spec.title,
        rooms: [],
        assignedRoom: null,
        adultEligible: false,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  const activeIds = (membershipsRes.data ?? []).map((m) => m.room_id);
  const memberByRoom = new Map((membershipsRes.data ?? []).map((m) => [m.room_id, m]));
  const cursorByRoom = new Map((cursorsRes.data ?? []).map((c) => [c.room_id, c]));

  if (activeIds.length === 0) {
    return NextResponse.json(
      {
        status: 'needs_sync',
        trackLabel: spec.label,
        expectedRoomTitle: spec.title,
        rooms: [],
        assignedRoom: null,
        adultEligible: true,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  const { data: roomRows } = await client
    .from('rooms')
    .select(
      'id, title, slow_mode_seconds, archived, track_key, subject, board, class_level, stream, semester, language, topic_summary, audience, auto_join_eligible',
    )
    .in('id', activeIds)
    .eq('archived', false)
    .eq('audience', 'adult_room');

  const targetRow = (roomRows ?? []).find((r) => r.track_key === spec.trackKey);
  if (!targetRow) {
    return NextResponse.json(
      {
        status: 'needs_sync',
        trackLabel: spec.label,
        expectedRoomTitle: spec.title,
        rooms: [],
        assignedRoom: null,
        adultEligible: true,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  const membership = memberByRoom.get(targetRow.id);
  const cursor = cursorByRoom.get(targetRow.id);
  const isBanned = membership?.status === 'banned';
  const assignedRoom = {
    id: targetRow.id,
    roomId: targetRow.id,
    title: targetRow.title,
    slowModeSeconds: targetRow.slow_mode_seconds,
    trackKey: targetRow.track_key,
    subject: targetRow.subject ?? undefined,
    board: targetRow.board ?? undefined,
    classLevel: targetRow.class_level ?? undefined,
    stream: targetRow.stream ?? undefined,
    semester: targetRow.semester ?? undefined,
    language: targetRow.language ?? undefined,
    topicSummary: targetRow.topic_summary ?? undefined,
    audience: targetRow.audience,
    autoJoinEligible: Boolean(targetRow.auto_join_eligible),
    eligible: !isBanned,
    joined: membership?.status === 'active',
    accessState: isBanned ? ('banned' as const) : ('joined' as const),
    alias: membership?.alias ?? undefined,
    role: membership?.role ?? undefined,
    mutedUntil: membership?.muted_until ?? undefined,
    unreadCursor:
      cursor?.last_message_id && cursor?.last_server_timestamp
        ? {
            messageId: cursor.last_message_id,
            serverTimestamp: cursor.last_server_timestamp,
          }
        : undefined,
  };

  return NextResponse.json(
    {
      status: isBanned ? 'banned' : 'assigned',
      trackLabel: spec.label,
      expectedRoomTitle: spec.title,
      assignedRoom,
      rooms: [assignedRoom],
      adultEligible: true,
    },
    { status: 200, headers: NO_STORE },
  );
}
