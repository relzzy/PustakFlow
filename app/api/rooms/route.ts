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
    return NextResponse.json({ error: 'Rooms service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const { data, error } = await client
    .from('rooms')
    .select('id, title, slow_mode_seconds, archived')
    .eq('archived', false)
    .order('title', { ascending: true });

  if (error) {
    return NextResponse.json({ error: 'Could not load rooms.' }, { status: 403, headers: NO_STORE });
  }

  return NextResponse.json({ rooms: data ?? [] }, { status: 200, headers: NO_STORE });
}
