-- PustakFlow: allow verified adult users to discover and self-join open adult rooms.
-- Keeps minor/school tracks strictly isolated (audience = 'adult_room' only).
-- Never allows self-promotion to moderator or bypassing a ban.

create or replace function pf_private.is_verified_adult(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_eligibility e
    where e.user_id = p_uid
      and e.is_adult_verified = true
      and e.revoked_at is null
  );
$$;

revoke all on function pf_private.is_verified_adult(uuid) from public, anon;
grant execute on function pf_private.is_verified_adult(uuid) to authenticated;

drop policy if exists rooms_select_adult_discoverable on public.rooms;
create policy rooms_select_adult_discoverable
  on public.rooms
  for select
  to authenticated
  using (
    archived = false
    and audience = 'adult_room'
    and pf_private.is_verified_adult((select auth.uid()))
  );

grant insert on public.room_memberships to authenticated;

drop policy if exists room_memberships_join_adult_room on public.room_memberships;
create policy room_memberships_join_adult_room
  on public.room_memberships
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'member'
    and status = 'active'
    and pf_private.is_verified_adult((select auth.uid()))
    and exists (
      select 1
      from public.rooms r
      where r.id = room_id
        and r.archived = false
        and r.audience = 'adult_room'
        and r.auto_join_eligible = true
    )
  );
