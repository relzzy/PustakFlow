import { NextResponse } from 'next/server';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import {
  derivePseudonymousAlias,
  isRoomsEnabled,
  resolveAssignedRoomSpec,
} from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export async function POST() {
  if (!isRoomsEnabled()) {
    return NextResponse.json(
      { error: 'Live Rooms are disabled on this server.' },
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

  const { data: paths, error: pathErr } = await client
    .from('learning_paths')
    .select('role, steps, position')
    .eq('user_id', auth.user.id)
    .order('position', { ascending: true })
    .limit(1);

  if (pathErr) {
    return NextResponse.json(
      { error: 'Could not read your saved learning path.' },
      { status: 500, headers: NO_STORE },
    );
  }

  const primary = paths?.[0];
  if (!primary) {
    return NextResponse.json(
      { status: 'no_track', room: null },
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
        roomTitle: spec.title,
        room: null,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  const alias = derivePseudonymousAlias(auth.user.id);
  const { data: rpcData, error: rpcErr } = await client.rpc('sync_my_assigned_room', {
    p_track_key: spec.trackKey,
    p_alias: alias,
  });

  if (rpcErr) {
    return NextResponse.json(
      { error: 'Could not sync your assigned track room.' },
      { status: 500, headers: NO_STORE },
    );
  }

  const result = (rpcData ?? {}) as {
    status?: string;
    roomId?: string;
    alias?: string;
    role?: string;
  };

  if (result.status !== 'assigned' || !result.roomId) {
    return NextResponse.json(
      {
        status: result.status ?? 'ineligible',
        trackLabel: spec.label,
        roomTitle: spec.title,
        room: null,
      },
      { status: result.status === 'banned' ? 403 : 200, headers: NO_STORE },
    );
  }

  const [roomRes, cursorRes, memRes] = await Promise.all([
    client
      .from('rooms')
      .select(
        'id, title, slow_mode_seconds, archived, track_key, subject, semester, topic_summary, audience, auto_join_eligible',
      )
      .eq('id', result.roomId)
      .maybeSingle(),
    client
      .from('room_read_cursors')
      .select('last_message_id, last_server_timestamp')
      .eq('room_id', result.roomId)
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client
      .from('room_memberships')
      .select('alias, role, muted_until')
      .eq('room_id', result.roomId)
      .eq('user_id', auth.user.id)
      .maybeSingle(),
  ]);

  const roomRow = roomRes.data;
  const assignedRoom = roomRow
    ? {
        id: roomRow.id,
        roomId: roomRow.id,
        title: roomRow.title,
        slowModeSeconds: roomRow.slow_mode_seconds,
        trackKey: roomRow.track_key,
        subject: roomRow.subject ?? undefined,
        semester: roomRow.semester ?? undefined,
        topicSummary: roomRow.topic_summary ?? undefined,
        audience: roomRow.audience,
        autoJoinEligible: true,
        eligible: true,
        joined: true,
        accessState: 'joined' as const,
        alias: memRes.data?.alias ?? result.alias ?? alias,
        role: (memRes.data?.role ?? result.role ?? 'member') as 'member' | 'moderator',
        mutedUntil: memRes.data?.muted_until ?? undefined,
        unreadCursor:
          cursorRes.data?.last_message_id && cursorRes.data?.last_server_timestamp
            ? {
                messageId: cursorRes.data.last_message_id,
                serverTimestamp: cursorRes.data.last_server_timestamp,
              }
            : undefined,
      }
    : null;

  return NextResponse.json(
    {
      status: 'assigned',
      trackLabel: spec.label,
      roomTitle: assignedRoom?.title ?? spec.title,
      assignedRoom,
      rooms: assignedRoom ? [assignedRoom] : [],
      adultEligible: true,
    },
    { status: 200, headers: NO_STORE },
  );
}
