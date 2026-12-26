-- PustakFlow CHE-37: Invite-only adult Rooms schema, strict RLS, and ID-only private invalidation.
-- Adult verification is strictly independent of profile labels and Google identity.
-- No public channels, DMs, attachments, or anonymous access.

create table if not exists public.room_eligibility (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_adult_verified boolean not null default false,
  verification_source text not null default 'none' check (char_length(verification_source) <= 64),
  verified_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 80),
  visibility text not null default 'invite_only' check (visibility = 'invite_only'),
  slow_mode_seconds integer not null default 5 check (slow_mode_seconds between 0 and 300),
  archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.room_memberships (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  alias text not null check (char_length(btrim(alias)) between 2 and 32),
  role text not null default 'member' check (role in ('member', 'moderator')),
  status text not null default 'active' check (status in ('active', 'banned', 'left')),
  muted_until timestamptz,
  joined_at timestamptz not null default timezone('utc', now()),
  primary key (room_id, user_id),
  unique (room_id, alias)
);

create table if not exists public.room_invites (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  created_by uuid references auth.users (id) on delete set null,
  max_uses integer not null default 1 check (max_uses between 1 and 50),
  uses integer not null default 0 check (uses >= 0),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  alias text not null check (char_length(btrim(alias)) between 2 and 32),
  body text not null check (char_length(btrim(body)) between 1 and 1200),
  reply_to_id uuid references public.room_messages (id) on delete set null,
  client_send_id text not null check (char_length(client_send_id) between 8 and 100),
  server_timestamp timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (room_id, author_id, client_send_id)
);

create index if not exists room_messages_room_cursor_idx
  on public.room_messages (room_id, server_timestamp desc, id desc);

create table if not exists public.room_user_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.room_reports (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  message_id uuid references public.room_messages (id) on delete set null,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.room_read_cursors (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_message_id uuid,
  last_server_timestamp timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (room_id, user_id)
);

create table if not exists public.room_audit_log (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) <= 64),
  target_id uuid,
  created_at timestamptz not null default timezone('utc', now())
);

-- Private helper schema keeps authorization checks out of public API exposure.
create schema if not exists pf_private;
revoke all on schema pf_private from public, anon, authenticated;

create or replace function pf_private.is_verified_adult(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_eligibility e
    where e.user_id = p_uid
      and e.is_adult_verified = true
      and e.revoked_at is null
  );
$$;

create or replace function pf_private.is_active_member(p_room_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select pf_private.is_verified_adult(p_uid)
    and exists (
      select 1 from public.room_memberships m
      where m.room_id = p_room_id
        and m.user_id = p_uid
        and m.status = 'active'
    );
$$;

create or replace function pf_private.is_room_moderator(p_room_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select pf_private.is_active_member(p_room_id, p_uid)
    and exists (
      select 1 from public.room_memberships m
      where m.room_id = p_room_id
        and m.user_id = p_uid
        and m.role = 'moderator'
        and m.status = 'active'
    );
$$;

revoke all on function pf_private.is_verified_adult(uuid) from public, anon;
revoke all on function pf_private.is_active_member(uuid, uuid) from public, anon;
revoke all on function pf_private.is_room_moderator(uuid, uuid) from public, anon;
grant usage on schema pf_private to authenticated;
grant execute on function pf_private.is_verified_adult(uuid) to authenticated;
grant execute on function pf_private.is_active_member(uuid, uuid) to authenticated;
grant execute on function pf_private.is_room_moderator(uuid, uuid) to authenticated;

-- Enable RLS on all rooms tables.
alter table public.room_eligibility enable row level security;
alter table public.rooms enable row level security;
alter table public.room_memberships enable row level security;
alter table public.room_invites enable row level security;
alter table public.room_messages enable row level security;
alter table public.room_user_blocks enable row level security;
alter table public.room_reports enable row level security;
alter table public.room_read_cursors enable row level security;
alter table public.room_audit_log enable row level security;

-- Revoke all from public/anon; grant only minimum required operations to authenticated.
revoke all on public.room_eligibility, public.rooms, public.room_memberships,
  public.room_invites, public.room_messages, public.room_user_blocks,
  public.room_reports, public.room_read_cursors, public.room_audit_log
  from public, anon, authenticated;

grant select on public.room_eligibility to authenticated;
grant select on public.rooms to authenticated;
grant select on public.room_memberships to authenticated;
grant select, insert, update on public.room_messages to authenticated;
grant select, insert, delete on public.room_user_blocks to authenticated;
grant select, insert on public.room_reports to authenticated;
grant select, insert, update on public.room_read_cursors to authenticated;
grant select on public.room_audit_log to authenticated;

-- room_eligibility: user can only inspect their own status; never self-verify.
drop policy if exists room_eligibility_select_own on public.room_eligibility;
create policy room_eligibility_select_own
  on public.room_eligibility for select to authenticated
  using ((select auth.uid()) = user_id);

-- rooms: only active verified-adult members may view a room.
drop policy if exists rooms_select_member on public.rooms;
create policy rooms_select_member
  on public.rooms for select to authenticated
  using (pf_private.is_active_member(id, (select auth.uid())));

-- room_memberships: active members see their room roster; no self-join or self-promotion.
drop policy if exists room_memberships_select_member on public.room_memberships;
create policy room_memberships_select_member
  on public.room_memberships for select to authenticated
  using (
    (select auth.uid()) = user_id
    or pf_private.is_active_member(room_id, (select auth.uid()))
  );

-- room_messages: active verified-adult members only, author must match auth.uid(),
-- muted users cannot insert, and blocks hide sender messages only from the blocker.
drop policy if exists room_messages_select_member on public.room_messages;
create policy room_messages_select_member
  on public.room_messages for select to authenticated
  using (
    pf_private.is_active_member(room_id, (select auth.uid()))
    and not exists (
      select 1 from public.room_user_blocks b
      where b.blocker_id = (select auth.uid()) and b.blocked_id = author_id
    )
  );

drop policy if exists room_messages_insert_member on public.room_messages;
create policy room_messages_insert_member
  on public.room_messages for insert to authenticated
  with check (
    (select auth.uid()) = author_id
    and deleted_at is null
    and pf_private.is_active_member(room_id, (select auth.uid()))
    and exists (
      select 1 from public.room_memberships m
      where m.room_id = room_messages.room_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and m.alias = room_messages.alias
        and (m.muted_until is null or m.muted_until <= timezone('utc', now()))
    )
  );

drop policy if exists room_messages_soft_delete on public.room_messages;
create policy room_messages_soft_delete
  on public.room_messages for update to authenticated
  using (
    (select auth.uid()) = author_id
    or pf_private.is_room_moderator(room_id, (select auth.uid()))
  )
  with check (
    ((select auth.uid()) = author_id or pf_private.is_room_moderator(room_id, (select auth.uid())))
    and deleted_at is not null
  );

-- room_user_blocks: strictly private to the blocker.
drop policy if exists room_user_blocks_select_own on public.room_user_blocks;
create policy room_user_blocks_select_own
  on public.room_user_blocks for select to authenticated
  using ((select auth.uid()) = blocker_id);

drop policy if exists room_user_blocks_insert_own on public.room_user_blocks;
create policy room_user_blocks_insert_own
  on public.room_user_blocks for insert to authenticated
  with check ((select auth.uid()) = blocker_id);

drop policy if exists room_user_blocks_delete_own on public.room_user_blocks;
create policy room_user_blocks_delete_own
  on public.room_user_blocks for delete to authenticated
  using ((select auth.uid()) = blocker_id);

-- room_reports: reporters see own; moderators see reports for their room only.
drop policy if exists room_reports_select on public.room_reports;
create policy room_reports_select
  on public.room_reports for select to authenticated
  using (
    (select auth.uid()) = reporter_id
    or pf_private.is_room_moderator(room_id, (select auth.uid()))
  );

drop policy if exists room_reports_insert on public.room_reports;
create policy room_reports_insert
  on public.room_reports for insert to authenticated
  with check (
    (select auth.uid()) = reporter_id
    and pf_private.is_active_member(room_id, (select auth.uid()))
  );

-- room_read_cursors: owner-only for active rooms.
drop policy if exists room_read_cursors_select_own on public.room_read_cursors;
create policy room_read_cursors_select_own
  on public.room_read_cursors for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists room_read_cursors_insert_own on public.room_read_cursors;
create policy room_read_cursors_insert_own
  on public.room_read_cursors for insert to authenticated
  with check ((select auth.uid()) = user_id and pf_private.is_active_member(room_id, (select auth.uid())));

drop policy if exists room_read_cursors_update_own on public.room_read_cursors;
create policy room_read_cursors_update_own
  on public.room_read_cursors for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- room_audit_log: scoped moderator read-only.
drop policy if exists room_audit_log_select_mod on public.room_audit_log;
create policy room_audit_log_select_mod
  on public.room_audit_log for select to authenticated
  using (pf_private.is_room_moderator(room_id, (select auth.uid())));
