-- Verification script for CHE-13 owner-only Row Level Security.
-- Run against a disposable local/development Postgres instance AFTER applying
-- migrations/20261226000001_accounts_schema.sql.
-- Rolls back at the end so no test rows remain.

begin;

-- Seed two synthetic auth.users rows for owner / wrong-user checks.
insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-4000-8000-0000000000a1', 'authenticated', 'authenticated', 'synth-a@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b2', 'authenticated', 'authenticated', 'synth-b@example.invalid')
on conflict (id) do nothing;

-- 1. Anonymous role must have zero access to every table.
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
begin
  perform 1 from public.profiles;
  raise exception 'anon SELECT on profiles should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  perform 1 from public.user_preferences;
  raise exception 'anon SELECT on user_preferences should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  perform 1 from public.learning_paths;
  raise exception 'anon SELECT on learning_paths should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  perform 1 from public.tour_progress;
  raise exception 'anon SELECT on tour_progress should fail';
exception when insufficient_privilege then null;
end $$;

-- 2. User A can INSERT, SELECT, UPDATE, DELETE their own rows across all 4 tables.
reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}',
  true
);

insert into public.profiles (user_id, display_name)
values ('00000000-0000-4000-8000-0000000000a1', 'Reader A');

insert into public.user_preferences (user_id, language)
values ('00000000-0000-4000-8000-0000000000a1', 'kn');

insert into public.learning_paths (id, user_id, role, steps, position)
values ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-0000000000a1', 'student', array['school', 'cbse', 'class-10'], 0);

insert into public.tour_progress (user_id, version, step, status)
values ('00000000-0000-4000-8000-0000000000a1', 1, 'select', 'active');

do $$
begin
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'owner SELECT on profiles failed';
  end if;
  if (select count(*) from public.user_preferences) <> 1 then
    raise exception 'owner SELECT on user_preferences failed';
  end if;
  if (select count(*) from public.learning_paths) <> 1 then
    raise exception 'owner SELECT on learning_paths failed';
  end if;
  if (select count(*) from public.tour_progress) <> 1 then
    raise exception 'owner SELECT on tour_progress failed';
  end if;
end $$;

-- User A cannot insert rows owned by User B.
do $$
begin
  insert into public.profiles (user_id, display_name)
  values ('00000000-0000-4000-8000-0000000000b2', 'Spoofed');
  raise exception 'cross-user INSERT on profiles should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  insert into public.learning_paths (user_id, role, steps, position)
  values ('00000000-0000-4000-8000-0000000000b2', 'student', array['school'], 0);
  raise exception 'cross-user INSERT on learning_paths should fail';
exception when insufficient_privilege then null;
end $$;

-- User A updates own rows.
update public.profiles set display_name = 'Reader A Updated'
where user_id = '00000000-0000-4000-8000-0000000000a1';

update public.user_preferences set language = 'hi'
where user_id = '00000000-0000-4000-8000-0000000000a1';

update public.tour_progress set status = 'complete'
where user_id = '00000000-0000-4000-8000-0000000000a1' and version = 1;

-- 3. User B cannot read, update, or delete User A's rows.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}',
  true
);

do $$
declare affected integer;
begin
  if (select count(*) from public.profiles) <> 0 then
    raise exception 'wrong-user SELECT on profiles leaked rows';
  end if;
  if (select count(*) from public.user_preferences) <> 0 then
    raise exception 'wrong-user SELECT on user_preferences leaked rows';
  end if;
  if (select count(*) from public.learning_paths) <> 0 then
    raise exception 'wrong-user SELECT on learning_paths leaked rows';
  end if;
  if (select count(*) from public.tour_progress) <> 0 then
    raise exception 'wrong-user SELECT on tour_progress leaked rows';
  end if;

  update public.profiles set display_name = 'Hijacked'
  where user_id = '00000000-0000-4000-8000-0000000000a1';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'wrong-user UPDATE on profiles modified rows';
  end if;

  delete from public.learning_paths
  where id = '00000000-0000-4000-8000-000000000101';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'wrong-user DELETE on learning_paths deleted rows';
  end if;

  delete from public.tour_progress
  where user_id = '00000000-0000-4000-8000-0000000000a1';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'wrong-user DELETE on tour_progress deleted rows';
  end if;
end $$;

-- 4. User A can delete own rows cleanly.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}',
  true
);

delete from public.learning_paths where id = '00000000-0000-4000-8000-000000000101';
delete from public.tour_progress where user_id = '00000000-0000-4000-8000-0000000000a1' and version = 1;
delete from public.user_preferences where user_id = '00000000-0000-4000-8000-0000000000a1';
delete from public.profiles where user_id = '00000000-0000-4000-8000-0000000000a1';

do $$
begin
  if (select count(*) from public.profiles) <> 0
    or (select count(*) from public.user_preferences) <> 0
    or (select count(*) from public.learning_paths) <> 0
    or (select count(*) from public.tour_progress) <> 0
  then
    raise exception 'owner DELETE failed to remove rows';
  end if;
end $$;

rollback;
