import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import { isSchoolPilotEnabled } from '@/lib/cohorts';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const withdrawSchema = z.object({ action: z.literal('withdraw') }).strict();

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ cohortId: string }> },
) {
  if (!isSchoolPilotEnabled()) {
    return NextResponse.json(
      { error: 'School cohorts are currently unavailable pending safety and guardian approval.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const { cohortId } = await context.params;
  if (!UUID_RE.test(cohortId)) {
    return NextResponse.json({ error: 'Invalid cohort ID.' }, { status: 400, headers: NO_STORE });
  }

  const auth = await getVerifiedServerUser();
  if (!auth.configured || !auth.user) {
    return NextResponse.json({ error: 'Verified session required.' }, { status: 401, headers: NO_STORE });
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Cohort service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const { data, error } = await client
    .from('cohort_memberships')
    .select('cohort_id, role, alias, consent_status, status')
    .eq('cohort_id', cohortId)
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (error || !data || data.status !== 'active' || data.consent_status !== 'granted') {
    return NextResponse.json({ error: 'Active consented membership required.' }, { status: 403, headers: NO_STORE });
  }

  return NextResponse.json({ membership: data }, { status: 200, headers: NO_STORE });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ cohortId: string }> },
) {
  if (!isSchoolPilotEnabled()) {
    return NextResponse.json(
      { error: 'School cohorts are currently unavailable pending safety and guardian approval.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const { cohortId } = await context.params;
  if (!UUID_RE.test(cohortId)) {
    return NextResponse.json({ error: 'Invalid cohort ID.' }, { status: 400, headers: NO_STORE });
  }

  const auth = await getVerifiedServerUser();
  if (!auth.configured || !auth.user) {
    return NextResponse.json({ error: 'Verified session required.' }, { status: 401, headers: NO_STORE });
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

  const parsed = withdrawSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Only explicit consent withdrawal is permitted.' }, { status: 400, headers: NO_STORE });
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Cohort service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const { error: memErr } = await client
    .from('cohort_memberships')
    .update({ status: 'withdrawn', consent_status: 'withdrawn' })
    .eq('cohort_id', cohortId)
    .eq('user_id', auth.user.id);

  if (memErr) {
    return NextResponse.json({ error: 'Could not withdraw membership.' }, { status: 403, headers: NO_STORE });
  }

  await client.from('cohort_consent_events').insert({
    cohort_id: cohortId,
    user_id: auth.user.id,
    event_type: 'withdrawn',
  });

  return NextResponse.json({ ok: true, status: 'withdrawn' }, { status: 200, headers: NO_STORE });
}
