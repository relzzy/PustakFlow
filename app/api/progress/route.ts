import { NextResponse } from 'next/server';
import { createSupabaseServerClient, getVerifiedServerUser } from '@/lib/supabase/server';
import { Problem, readBoundedJson } from '@/lib/server/sarvam';
import { mergeProgress, validateProgress, type ProgressEvent } from '@/lib/progress-sync';
import { readPrivacyFeatureFlags } from '@/lib/integration/privacy-sync';

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

type DbProgressRow = {
  event_id: string;
  schema_version: 1;
  device_id: string;
  user_id: string;
  document_ref: string;
  kind: 'progress' | 'tombstone' | 'relink';
  position: ProgressEvent['position'] | null;
  due_at: number | null;
  updated_at: number;
  deleted: boolean;
  relink_of: string | null;
  approved_fields: ProgressEvent['approvedFields'];
};

function rowToEvent(row: DbProgressRow): ProgressEvent {
  return {
    schemaVersion: row.schema_version,
    eventId: row.event_id,
    deviceId: row.device_id,
    accountId: row.user_id,
    documentRef: row.document_ref,
    kind: row.kind,
    ...(row.position ? { position: row.position } : {}),
    ...(row.due_at !== null && row.due_at !== undefined ? { dueAt: row.due_at } : {}),
    updatedAt: Number(row.updated_at),
    ...(row.deleted ? { deleted: true } : {}),
    ...(row.relink_of ? { relinkOf: row.relink_of } : {}),
    approvedFields: row.approved_fields ?? [],
  };
}

export async function GET() {
  const flags = readPrivacyFeatureFlags();
  if (!flags.deviceSync) {
    return NextResponse.json(
      { error: 'Device progress sync is disabled until verified.' },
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
    return NextResponse.json({ error: 'Sync service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const settings = await client
    .from('privacy_settings')
    .select('opt_in_progress_sync')
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (!settings.data?.opt_in_progress_sync) {
    return NextResponse.json(
      { error: 'Enable opt-in progress sync in Privacy settings first.' },
      { status: 403, headers: NO_STORE },
    );
  }

  const { data, error } = await client
    .from('progress_sync_events')
    .select(
      'event_id, schema_version, device_id, user_id, document_ref, kind, position, due_at, updated_at, deleted, relink_of, approved_fields',
    )
    .eq('user_id', auth.user.id)
    .order('updated_at', { ascending: true });

  if (error) {
    return NextResponse.json({ error: 'Could not fetch progress events.' }, { status: 403, headers: NO_STORE });
  }

  return NextResponse.json(
    { events: ((data ?? []) as DbProgressRow[]).map(rowToEvent) },
    { status: 200, headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  const flags = readPrivacyFeatureFlags();
  if (!flags.deviceSync) {
    return NextResponse.json(
      { error: 'Device progress sync is disabled until verified.' },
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
    rawBody = await readBoundedJson(request, 131072);
  } catch (error) {
    const status = error instanceof Problem ? error.status : 400;
    return NextResponse.json(
      { error: status === 413 ? 'Request payload too large.' : 'Invalid JSON payload.' },
      { status, headers: NO_STORE },
    );
  }

  const rawEvents =
    rawBody && typeof rawBody === 'object' && Array.isArray((rawBody as { events?: unknown }).events)
      ? (rawBody as { events: unknown[] }).events
      : null;
  if (!rawEvents) {
    return NextResponse.json({ error: 'Request must include an events array.' }, { status: 400, headers: NO_STORE });
  }

  const validated = validateProgress(rawEvents);
  if (!validated.ok) {
    return NextResponse.json(
      { error: 'Progress batch failed allowlist validation.', details: validated.errors },
      { status: 400, headers: NO_STORE },
    );
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return NextResponse.json({ error: 'Sync service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const settings = await client
    .from('privacy_settings')
    .select('opt_in_progress_sync')
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (!settings.data?.opt_in_progress_sync) {
    return NextResponse.json(
      { error: 'Opt-in progress sync is disabled for this account.' },
      { status: 403, headers: NO_STORE },
    );
  }

  const existingRes = await client
    .from('progress_sync_events')
    .select(
      'event_id, schema_version, device_id, user_id, document_ref, kind, position, due_at, updated_at, deleted, relink_of, approved_fields',
    )
    .eq('user_id', auth.user.id);

  if (existingRes.error) {
    return NextResponse.json({ error: 'Could not read existing progress state.' }, { status: 403, headers: NO_STORE });
  }

  const remoteEvents = ((existingRes.data ?? []) as DbProgressRow[]).map(rowToEvent);
  const merged = mergeProgress(validated.events, remoteEvents, {
    accountId: auth.user.id,
    syncEnabled: true,
  });

  if (merged.forwarded.length > 0) {
    const rows = merged.forwarded.map((evt) => ({
      user_id: auth.user!.id,
      event_id: evt.eventId,
      schema_version: evt.schemaVersion,
      device_id: evt.deviceId,
      document_ref: evt.documentRef,
      kind: evt.kind,
      position: evt.position ?? null,
      due_at: evt.dueAt ?? null,
      updated_at: evt.updatedAt,
      deleted: evt.deleted === true,
      relink_of: evt.relinkOf ?? null,
      approved_fields: evt.approvedFields,
    }));

    const { error: upsertErr } = await client
      .from('progress_sync_events')
      .upsert(rows, { onConflict: 'user_id,event_id', ignoreDuplicates: true });

    if (upsertErr) {
      return NextResponse.json({ error: 'Could not persist progress events.' }, { status: 500, headers: NO_STORE });
    }
  }

  return NextResponse.json(
    {
      accepted: merged.forwarded.length,
      duplicates: merged.duplicates,
      conflicts: merged.conflicts,
      rejected: merged.rejected,
      ignored: merged.ignored,
      tombstones: merged.tombstones,
      state: merged.state,
    },
    { status: 200, headers: NO_STORE },
  );
}
