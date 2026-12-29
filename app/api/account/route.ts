import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import {
  DATA_INVENTORY,
  isReauthFresh,
  readPrivacyFeatureFlags,
} from '@/lib/integration/privacy-sync';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

const privacySettingsPatchSchema = z
  .object({
    memoryPaused: z.boolean().optional(),
    clearOnSignOut: z.boolean().optional(),
    optInProgressSync: z.boolean().optional(),
    explanationLanguage: z
      .enum(['en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od'])
      .optional(),
    level: z.enum(['simple', 'standard', 'deep']).optional(),
  })
  .strict();

const accountActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('export') }).strict(),
  z.object({ action: z.literal('forget_sync_events') }).strict(),
  z
    .object({
      action: z.literal('request_deletion'),
      confirmed: z.literal(true),
      note: z.string().max(200).optional(),
    })
    .strict(),
]);

export async function GET() {
  const auth = await getVerifiedServerUser();
  if (!auth.configured || !auth.user) {
    return NextResponse.json(
      { error: 'Verified account session required.' },
      { status: 401, headers: NO_STORE },
    );
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Account service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const { data } = await client
    .from('privacy_settings')
    .select(
      'memory_paused, clear_on_sign_out, opt_in_progress_sync, cloud_personalization_allowed, explanation_language, level, updated_at',
    )
    .eq('user_id', auth.user.id)
    .maybeSingle();

  return NextResponse.json(
    {
      settings: data ?? {
        memory_paused: false,
        clear_on_sign_out: true,
        opt_in_progress_sync: false,
        cloud_personalization_allowed: false,
        explanation_language: 'en',
        level: 'standard',
      },
      flags: readPrivacyFeatureFlags(),
      inventory: DATA_INVENTORY,
    },
    { status: 200, headers: NO_STORE },
  );
}

export async function PATCH(request: Request) {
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

  const parsed = privacySettingsPatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid privacy settings payload.' }, { status: 400, headers: NO_STORE });
  }

  const flags = readPrivacyFeatureFlags();
  if (parsed.data.optInProgressSync === true && !flags.deviceSync) {
    return NextResponse.json(
      { error: 'Device progress sync is disabled until host verification completes.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Account service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const updateRow = {
    user_id: auth.user.id,
    ...(parsed.data.memoryPaused !== undefined ? { memory_paused: parsed.data.memoryPaused } : {}),
    ...(parsed.data.clearOnSignOut !== undefined ? { clear_on_sign_out: parsed.data.clearOnSignOut } : {}),
    ...(parsed.data.optInProgressSync !== undefined
      ? { opt_in_progress_sync: parsed.data.optInProgressSync }
      : {}),
    ...(parsed.data.explanationLanguage !== undefined
      ? { explanation_language: parsed.data.explanationLanguage }
      : {}),
    ...(parsed.data.level !== undefined ? { level: parsed.data.level } : {}),
    cloud_personalization_allowed: false,
  };

  const { data, error } = await client
    .from('privacy_settings')
    .upsert(updateRow, { onConflict: 'user_id' })
    .select(
      'memory_paused, clear_on_sign_out, opt_in_progress_sync, cloud_personalization_allowed, explanation_language, level, updated_at',
    )
    .single();

  if (error) {
    return NextResponse.json({ error: 'Could not update privacy settings.' }, { status: 403, headers: NO_STORE });
  }

  return NextResponse.json({ settings: data }, { status: 200, headers: NO_STORE });
}

export async function POST(request: Request) {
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

  const parsed = accountActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid account data-rights action.' }, { status: 400, headers: NO_STORE });
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Account service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const uid = auth.user.id;

  if (parsed.data.action === 'export') {
    const [profile, prefs, paths, tour, privacy, syncEvents] = await Promise.all([
      client.from('profiles').select('display_name, created_at, updated_at').eq('user_id', uid).maybeSingle(),
      client.from('user_preferences').select('language, updated_at').eq('user_id', uid).maybeSingle(),
      client.from('learning_paths').select('role, steps, position, updated_at').eq('user_id', uid),
      client.from('tour_progress').select('version, step, status, updated_at').eq('user_id', uid),
      client
        .from('privacy_settings')
        .select(
          'memory_paused, clear_on_sign_out, opt_in_progress_sync, cloud_personalization_allowed, explanation_language, level, updated_at',
        )
        .eq('user_id', uid)
        .maybeSingle(),
      client
        .from('progress_sync_events')
        .select('event_id, schema_version, device_id, document_ref, kind, position, due_at, updated_at, deleted, relink_of, approved_fields')
        .eq('user_id', uid),
    ]);

    return NextResponse.json(
      {
        exportVersion: 1,
        exportedAt: new Date().toISOString(),
        profile: profile.data ?? null,
        preferences: prefs.data ?? null,
        learningPaths: paths.data ?? [],
        tourProgress: tour.data ?? [],
        privacySettings: privacy.data ?? null,
        progressSyncEvents: syncEvents.data ?? [],
      },
      { status: 200, headers: NO_STORE },
    );
  }

  if (parsed.data.action === 'forget_sync_events') {
    const { error } = await client.from('progress_sync_events').delete().eq('user_id', uid);
    if (error) {
      return NextResponse.json({ error: 'Could not delete synced progress events.' }, { status: 500, headers: NO_STORE });
    }
    return NextResponse.json({ ok: true, deleted: 'progress_sync_events' }, { status: 200, headers: NO_STORE });
  }

  // Confirmed account deletion requires fresh re-authentication.
  if (!isReauthFresh(auth.user.last_sign_in_at)) {
    return NextResponse.json(
      {
        error: 'Please re-authenticate before requesting account deletion.',
        code: 'reauth_required',
      },
      { status: 403, headers: NO_STORE },
    );
  }

  const { data: reqRow, error: reqErr } = await client
    .from('account_deletion_requests')
    .insert({
      user_id: uid,
      reauthenticated_at: auth.user.last_sign_in_at ?? new Date().toISOString(),
      status: 'pending',
      note: parsed.data.note?.trim() || null,
    })
    .select('id, status, requested_at')
    .single();

  if (reqErr || !reqRow) {
    return NextResponse.json({ error: 'Could not record deletion request.' }, { status: 500, headers: NO_STORE });
  }

  return NextResponse.json({ ok: true, request: reqRow }, { status: 202, headers: NO_STORE });
}
