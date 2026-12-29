import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import { isRoomsEnabled, validateAlias } from '@/lib/rooms-transport';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

const joinBodySchema = z
  .object({
    roomId: z.string().uuid(),
    alias: z.string().min(2).max(32),
  })
  .strict();

export async function POST(request: NextRequest) {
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

  const parsed = joinBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid join request.' },
      { status: 400, headers: NO_STORE },
    );
  }

  const cleanAlias = validateAlias(parsed.data.alias);
  if (!cleanAlias) {
    return NextResponse.json(
      { error: 'Choose a pseudonymous room alias (2–32 chars, no email address).' },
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

  const [eligRes, roomRes, existingRes] = await Promise.all([
    client
      .from('room_eligibility')
      .select('is_adult_verified, revoked_at')
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    client
      .from('rooms')
      .select('id, archived, audience, auto_join_eligible')
      .eq('id', parsed.data.roomId)
      .maybeSingle(),
    client
      .from('room_memberships')
      .select('status, alias, role')
      .eq('room_id', parsed.data.roomId)
      .eq('user_id', auth.user.id)
      .maybeSingle(),
  ]);

  if (!eligRes.data?.is_adult_verified || eligRes.data.revoked_at) {
    return NextResponse.json(
      { error: 'Verified adult eligibility is required for Live Rooms.' },
      { status: 403, headers: NO_STORE },
    );
  }

  if (!roomRes.data || roomRes.data.archived || roomRes.data.audience !== 'adult_room') {
    return NextResponse.json(
      { error: 'Room is unavailable for joining.' },
      { status: 403, headers: NO_STORE },
    );
  }

  if (existingRes.data?.status === 'banned') {
    return NextResponse.json(
      { error: 'Your access to this room is banned.' },
      { status: 403, headers: NO_STORE },
    );
  }

  if (existingRes.data?.status === 'active') {
    return NextResponse.json(
      {
        joined: true,
        roomId: parsed.data.roomId,
        alias: existingRes.data.alias,
        role: existingRes.data.role,
      },
      { status: 200, headers: NO_STORE },
    );
  }

  if (!roomRes.data.auto_join_eligible) {
    return NextResponse.json(
      { error: 'This room requires an invitation from a moderator.' },
      { status: 403, headers: NO_STORE },
    );
  }

  const { error: insertErr } = await client.from('room_memberships').insert({
    room_id: parsed.data.roomId,
    user_id: auth.user.id,
    alias: cleanAlias,
    role: 'member',
    status: 'active',
  });

  if (insertErr) {
    const isAliasConflict = insertErr.code === '23505';
    return NextResponse.json(
      {
        error: isAliasConflict
          ? 'That alias or membership already exists in this room. Try another alias.'
          : 'Could not join room.',
      },
      { status: isAliasConflict ? 409 : 403, headers: NO_STORE },
    );
  }

  return NextResponse.json(
    { joined: true, roomId: parsed.data.roomId, alias: cleanAlias, role: 'member' },
    { status: 201, headers: NO_STORE },
  );
}
