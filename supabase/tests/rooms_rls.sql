-- Transactional RLS verification for CHE-37 invite-only adult Rooms.
-- Rolls back at the end so zero synthetic records remain.

begin;

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-4000-8000-000000000aa1', 'authenticated', 'authenticated', 'room-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000bb2', 'authenticated', 'authenticated', 'room-b@example.invalid'),
  ('00000000-0000-4000-8000-000000000cc3', 'authenticated', 'authenticated', 'room-c@example.invalid')
on conflict (id) do nothing;

insert into public.room_eligibility (user_id, is_adult_verified, verification_source, verified_at)
values
  ('00000000-0000-4000-8000-000000000aa1', true, 'pilot-check', now()),
  ('00000000-0000-4000-8000-000000000bb2', true, 'pilot-check', now()),
  ('00000000-0000-4000-8000-000000000cc3', false, 'none', null)
on conflict (user_id) do nothing;

insert into public.rooms (id, title)
values ('00000000-0000-4000-8000-000000000f01', 'Physics Study Cohort');

insert into public.room_memberships (room_id, user_id, alias, role, status)
values
  ('00000000-0000-4000-8000-000000000f01', '00000000-0000-4000-8000-000000000aa1', 'Hawk', 'moderator', 'active'),
  ('00000000-0000-4000-8000-000000000f01', '00000000-0000-4000-8000-000000000bb2', 'Kestrel', 'member', 'active');

-- 1. Anonymous user denied.
set local role anon;
do $$
begin
  perform 1 from public.room_messages;
  raise exception 'anon SELECT on room_messages should fail';
exception when insufficient_privilege then null;
end $$;

-- 2. Ineligible (unverified adult) user denied even if querying rooms.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000cc3","role":"authenticated"}', true);

do $$
begin
  if (select count(*) from public.rooms) <> 0 then
    raise exception 'ineligible user saw room';
  end if;
  if (select count(*) from public.room_messages) <> 0 then
    raise exception 'ineligible user saw messages';
  end if;
end $$;

-- 3. Active adult member A posts idempotent message.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000aa1","role":"authenticated"}', true);

insert into public.room_messages (room_id, author_id, alias, body, client_send_id)
values ('00000000-0000-4000-8000-000000000f01', '00000000-0000-4000-8000-000000000aa1', 'Hawk', 'Welcome to chapter 2', 'send-0001-abcd');

-- 4. Active adult member B sees message, then blocks A and stops seeing A's messages.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000bb2","role":"authenticated"}', true);

do $$
begin
  if (select count(*) from public.room_messages) <> 1 then
    raise exception 'member B should see member A message';
  end if;
end $$;

insert into public.room_user_blocks (blocker_id, blocked_id)
values ('00000000-0000-4000-8000-000000000bb2', '00000000-0000-4000-8000-000000000aa1');

do $$
begin
  if (select count(*) from public.room_messages) <> 0 then
    raise exception 'blocked author message leaked to blocker';
  end if;
end $$;

-- 5. Blocks remain private from the blocked peer.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000aa1","role":"authenticated"}', true);

do $$
begin
  if (select count(*) from public.room_user_blocks) <> 0 then
    raise exception 'block list leaked to blocked peer';
  end if;
end $$;

-- 6. Banned member immediately loses read and write access.
reset role;
update public.room_memberships
set status = 'banned'
where room_id = '00000000-0000-4000-8000-000000000f01'
  and user_id = '00000000-0000-4000-8000-000000000bb2';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000bb2","role":"authenticated"}', true);

do $$
begin
  if (select count(*) from public.room_messages) <> 0 then
    raise exception 'banned member still read messages';
  end if;
  begin
    insert into public.room_messages (room_id, author_id, alias, body, client_send_id)
    values ('00000000-0000-4000-8000-000000000f01', '00000000-0000-4000-8000-000000000bb2', 'Kestrel', 'Should fail', 'send-0002-efgh');
    raise exception 'banned member posted message';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'ROOMS_RLS_ALL_PASSED' as result;
