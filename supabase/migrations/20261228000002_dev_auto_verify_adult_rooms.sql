-- Dev/test convenience migration for pustakflow-dev:
-- Automatically creates/updates room_eligibility for authenticated non-revoked users
-- joining adult track rooms via sync_my_assigned_room(), so new test accounts can chat
-- immediately without manual SQL inserts. School cohorts stay strictly separated.
-- Before public production launch, restore manual/KYC adult verification in this function.

create or replace function public.sync_my_assigned_room(p_track_key text, p_alias text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room record;
  v_existing record;
  v_clean_alias text;
  v_suffix text;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;

  if exists (
    select 1 from public.room_eligibility e
    where e.user_id = v_uid and e.revoked_at is not null
  ) then
    return jsonb_build_object('status', 'ineligible');
  end if;

  select id, title, subject, semester, topic_summary, track_key, slow_mode_seconds
    into v_room
  from public.rooms
  where track_key = p_track_key
    and audience = 'adult_room'
    and archived = false
    and auto_join_eligible = true
  limit 1;

  if not found then
    return jsonb_build_object('status', 'room_not_found');
  end if;

  insert into public.room_eligibility (user_id, is_adult_verified, revoked_at)
  values (v_uid, true, null)
  on conflict (user_id) do update
  set is_adult_verified = true
  where public.room_eligibility.revoked_at is null;

  update public.room_memberships m
  set status = 'left'
  from public.rooms r
  where m.room_id = r.id
    and m.user_id = v_uid
    and m.status = 'active'
    and r.audience = 'adult_room'
    and m.room_id <> v_room.id;

  select room_id, alias, role, status, muted_until
    into v_existing
  from public.room_memberships
  where room_id = v_room.id
    and user_id = v_uid
  limit 1;

  if found and v_existing.status = 'banned' then
    return jsonb_build_object('status', 'banned', 'roomId', v_room.id);
  end if;

  v_clean_alias := left(regexp_replace(btrim(coalesce(p_alias, '')), '[^A-Za-z0-9 _-]', '', 'g'), 32);
  if char_length(v_clean_alias) < 2 then
    v_clean_alias := 'Reader-' || upper(left(replace(v_uid::text, '-', ''), 5));
  end if;

  if found then
    if v_existing.status = 'left' then
      update public.room_memberships
      set status = 'active'
      where room_id = v_room.id
        and user_id = v_uid;
    end if;
    return jsonb_build_object(
      'status', 'assigned',
      'roomId', v_room.id,
      'alias', v_existing.alias,
      'role', v_existing.role
    );
  end if;

  if exists (
    select 1 from public.room_memberships
    where room_id = v_room.id and lower(alias) = lower(v_clean_alias)
  ) then
    v_suffix := upper(left(replace(v_uid::text, '-', ''), 4));
    v_clean_alias := left(v_clean_alias, 27) || '-' || v_suffix;
  end if;

  insert into public.room_memberships (room_id, user_id, alias, role, status)
  values (v_room.id, v_uid, v_clean_alias, 'member', 'active');

  return jsonb_build_object(
    'status', 'assigned',
    'roomId', v_room.id,
    'alias', v_clean_alias,
    'role', 'member'
  );
end;
$$;
