import { NextResponse } from 'next/server';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { isSchoolPilotEnabled } from '@/lib/cohorts';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export async function GET() {
  if (!isSchoolPilotEnabled()) {
    return NextResponse.json(
      { error: 'School cohorts are currently unavailable pending safety and guardian approval.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const auth = await getVerifiedServerUser();
  if (!auth.configured || !auth.user) {
    return NextResponse.json(
      { error: 'Verified session required.' },
      { status: 401, headers: NO_STORE },
    );
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Cohort service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const { data, error } = await client
    .from('school_cohorts')
    .select('id, label, active')
    .eq('active', true)
    .order('label', { ascending: true });

  if (error) {
    return NextResponse.json({ error: 'Not authorized for school cohorts.' }, { status: 403, headers: NO_STORE });
  }

  return NextResponse.json({ cohorts: data ?? [] }, { status: 200, headers: NO_STORE });
}
