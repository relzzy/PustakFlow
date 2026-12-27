import { NextResponse } from 'next/server';
import { getVerifiedServerUser, createSupabaseServerClient } from '@/lib/supabase/server';
import { isRoomsEnabled } from '@/lib/rooms-transport';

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

  const [eligRes, roomsRes, membershipsRes, cursorsRes] = await Promise.all([
    client
      .from('room_eligibility')
      .select('is_adult_verified, revoked_at')
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client
      .from('rooms')
      .select(
        'id, title, slow_mode_seconds, archived, track_key, subject, board, class_level, stream, semester, language, topic_summary, audience, auto_join_eligible',
      )
      .eq('archived', false)
      .eq('audience', 'adult_room')
      .order('title', { ascending: true }),
    client
      .from('room_memberships')
      .select('room_id, alias, role, status, muted_until')
      .eq('user_id', auth.user.id),
    client
      .from('room_read_cursors')
      .select('room_id, last_message_id, last_server_timestamp')
      .eq('user_id', auth.user.id),
  ]);

  if (roomsRes.error) {
    return NextResponse.json(
      { error: 'Could not load rooms.' },
      { status: 403, headers: NO_STORE },
    );
  }

  const adultEligible = Boolean(eligRes.data?.is_adult_verified && !eligRes.data?.revoked_at);
  const memberByRoom = new Map((membershipsRes.data ?? []).map((m) => [m.room_id, m]));
  const cursorByRoom = new Map((cursorsRes.data ?? []).map((c) => [c.room_id, c]));

  const rooms = (roomsRes.data ?? []).map((room) => {
    const membership = memberByRoom.get(room.id);
    const cursor = cursorByRoom.get(room.id);
    const joined = membership?.status === 'active';
    const accessState =
      membership?.status === 'banned'
        ? 'banned'
        : eligRes.data?.revoked_at
          ? 'revoked'
          : joined
            ? 'joined'
            : adultEligible
              ? 'available'
              : 'inaccessible';
    return {
      id: room.id,
      roomId: room.id,
      title: room.title,
      slowModeSeconds: room.slow_mode_seconds,
      trackKey: room.track_key,
      subject: room.subject ?? undefined,
      board: room.board ?? undefined,
      classLevel: room.class_level ?? undefined,
      stream: room.stream ?? undefined,
      semester: room.semester ?? undefined,
      language: room.language ?? undefined,
      topicSummary: room.topic_summary ?? undefined,
      audience: room.audience,
      autoJoinEligible: Boolean(room.auto_join_eligible),
      eligible: adultEligible && membership?.status !== 'banned',
      joined,
      accessState,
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
  });

  return NextResponse.json(
    { rooms, adultEligible },
    { status: 200, headers: NO_STORE },
  );
}
