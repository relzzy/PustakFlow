-- Verification script for CHE-32 owner-only Row Level Security and CHE-31 allowlist constraints.
-- Run against a disposable dev Postgres instance AFTER applying 20261226000004_progress_sync_schema.sql.
-- Rolls back at the end so no test rows remain.

begin;

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-4000-8000-0000000000c1', 'authenticated', 'authenticated', 'sync-a@example.invalid'),
  ('00000000-0000-4000-8000-0000000000d2', 'authenticated', 'authenticated', 'sync-b@example.invalid')
on conflict (id) do nothing;

-- 1. Anonymous role must have zero access to all 3 tables.
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
begin
  perform 1 from public.privacy_settings;
  raise exception 'anon SELECT on privacy_settings should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  perform 1 from public.progress_sync_events;
  raise exception 'anon SELECT on progress_sync_events should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  perform 1 from public.account_deletion_requests;
  raise exception 'anon SELECT on account_deletion_requests should fail';
exception when insufficient_privilege then null;
end $$;

-- 2. User A can INSERT, SELECT, UPDATE, DELETE their own rows.
reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}',
  true
);

insert into public.privacy_settings (user_id, memory_paused, clear_on_sign_out, opt_in_progress_sync)
values ('00000000-0000-4000-8000-0000000000c1', false, true, true);

insert into public.progress_sync_events (
  user_id, event_id, schema_version, device_id, document_ref, kind, position, updated_at, approved_fields
)
values (
  '00000000-0000-4000-8000-0000000000c1',
  'evt-1001',
  1,
  'dev-a',
  'doc-ref-1',
  'progress',
  '{"page":12,"offset":40,"mode":"Reading","zoom":1.1}'::jsonb,
  1735200000000,
  array['position']
);

insert into public.account_deletion_requests (user_id, reauthenticated_at, status)
values ('00000000-0000-4000-8000-0000000000c1', timezone('utc', now()), 'pending');

-- Reject forbidden keys inside position JSONB.
do $$
begin
  insert into public.progress_sync_events (
    user_id, event_id, schema_version, device_id, document_ref, kind, position, updated_at, approved_fields
  )
  values (
    '00000000-0000-4000-8000-0000000000c1',
    'evt-bad-pos',
    1,
    'dev-a',
    'doc-ref-1',
    'progress',
    '{"page":1,"title":"leaked"}'::jsonb,
    1735200000001,
    array['position']
  );
  raise exception 'forbidden position key should be rejected';
exception when check_violation then null;
end $$;

-- Reject enabling cloud_personalization_allowed while minor review is pending.
do $$
begin
  update public.privacy_settings set cloud_personalization_allowed = true
  where user_id = '00000000-0000-4000-8000-0000000000c1';
  raise exception 'cloud_personalization_allowed=true should be rejected';
exception when check_violation then null;
end $$;

-- Reject cross-user INSERT by User A claiming User B.
do $$
begin
  insert into public.progress_sync_events (
    user_id, event_id, schema_version, device_id, document_ref, kind, updated_at, approved_fields
  )
  values (
    '00000000-0000-4000-8000-0000000000d2',
    'evt-spoof',
    1,
    'dev-a',
    'doc-ref-1',
    'tombstone',
    1735200000002,
    '{}'
  );
  raise exception 'cross-user INSERT on progress_sync_events should fail';
exception when insufficient_privilege then null;
end $$;

-- 3. User B cannot read, update, or delete User A's rows.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}',
  true
);

do $$
declare affected integer;
begin
  if (select count(*) from public.privacy_settings) <> 0 then
    raise exception 'wrong-user SELECT on privacy_settings leaked rows';
  end if;
  if (select count(*) from public.progress_sync_events) <> 0 then
    raise exception 'wrong-user SELECT on progress_sync_events leaked rows';
  end if;
  if (select count(*) from public.account_deletion_requests) <> 0 then
    raise exception 'wrong-user SELECT on account_deletion_requests leaked rows';
  end if;

  update public.privacy_settings set memory_paused = true
  where user_id = '00000000-0000-4000-8000-0000000000c1';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'wrong-user UPDATE on privacy_settings modified rows';
  end if;

  delete from public.progress_sync_events
  where user_id = '00000000-0000-4000-8000-0000000000c1';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'wrong-user DELETE on progress_sync_events deleted rows';
  end if;
end $$;

-- 4. User A can cancel deletion request and clean up own rows.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}',
  true
);

update public.account_deletion_requests set status = 'cancelled'
where user_id = '00000000-0000-4000-8000-0000000000c1' and status = 'pending';

delete from public.progress_sync_events where user_id = '00000000-0000-4000-8000-0000000000c1';
delete from public.privacy_settings where user_id = '00000000-0000-4000-8000-0000000000c1';

do $$
begin
  if (select count(*) from public.progress_sync_events) <> 0
    or (select count(*) from public.privacy_settings) <> 0
  then
    raise exception 'owner DELETE failed to clean up rows';
  end if;
  if (select status from public.account_deletion_requests limit 1) <> 'cancelled' then
    raise exception 'owner cancel deletion request failed';
  end if;
end $$;

rollback;
