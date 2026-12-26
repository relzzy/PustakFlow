-- PustakFlow CHE-44: Isolated school cohort schema, consent lifecycle, and strict cross-cohort RLS.
-- Kept disabled in production behind PUSTAKFLOW_SCHOOL_PILOT_ENABLED=1 (default OFF / HOLD).
-- Zero real child data; adult rooms remain strictly inaccessible to minors.
-- Rollback:
--   drop function if exists pf_private.is_cohort_moderator(uuid, uuid);
--   drop function if exists pf_private.is_active_cohort_member(uuid, uuid);
--   drop table if exists public.cohort_consent_events;
--   drop table if exists public.cohort_incidents;
--   drop table if exists public.cohort_memberships;
--   drop table if exists public.school_cohorts;

create table if not exists public.school_cohorts (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(btrim(label)) between 2 and 80),
  active boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.cohort_memberships (
  cohort_id uuid not null references public.school_cohorts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'student' check (role in ('student', 'educator', 'moderator')),
  alias text not null check (char_length(btrim(alias)) between 2 and 32),
  consent_status text not null default 'pending' check (consent_status in ('pending', 'granted', 'withdrawn')),
  consent_updated_at timestamptz not null default timezone('utc', now()),
  status text not null default 'pending' check (status in ('pending', 'active', 'withdrawn', 'suspended')),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (cohort_id, user_id),
  unique (cohort_id, alias)
);

create table if not exists public.cohort_incidents (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.school_cohorts (id) on delete cascade,
  reporter_ref text not null check (char_length(btrim(reporter_ref)) between 2 and 64),
  category text not null check (char_length(btrim(category)) between 2 and 48),
  severity text not null default 'standard' check (severity in ('low', 'standard', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'triaged', 'escalated', 'closed')),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.cohort_consent_events (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.school_cohorts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null check (event_type in ('requested', 'granted', 'withdrawn')),
  occurred_at timestamptz not null default timezone('utc', now())
);

create index if not exists cohort_memberships_user_idx
  on public.cohort_memberships (user_id, cohort_id);
create index if not exists cohort_incidents_cohort_idx
  on public.cohort_incidents (cohort_id, created_at desc);
create index if not exists cohort_consent_events_user_idx
  on public.cohort_consent_events (user_id, cohort_id, occurred_at desc);

create schema if not exists pf_private;
revoke all on schema pf_private from public, anon, authenticated;

create or replace function pf_private.is_active_cohort_member(p_cohort_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cohort_memberships m
    join public.school_cohorts c on c.id = m.cohort_id
    where m.cohort_id = p_cohort_id
      and m.user_id = p_uid
      and m.status = 'active'
      and m.consent_status = 'granted'
      and c.active = true
      and c.archived_at is null
  );
$$;

create or replace function pf_private.is_cohort_moderator(p_cohort_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select pf_private.is_active_cohort_member(p_cohort_id, p_uid)
    and exists (
      select 1 from public.cohort_memberships m
      where m.cohort_id = p_cohort_id
        and m.user_id = p_uid
        and m.role = 'moderator'
        and m.status = 'active'
        and m.consent_status = 'granted'
    );
$$;

revoke all on function pf_private.is_active_cohort_member(uuid, uuid) from public, anon;
revoke all on function pf_private.is_cohort_moderator(uuid, uuid) from public, anon;
grant usage on schema pf_private to authenticated;
grant execute on function pf_private.is_active_cohort_member(uuid, uuid) to authenticated;
grant execute on function pf_private.is_cohort_moderator(uuid, uuid) to authenticated;

alter table public.school_cohorts enable row level security;
alter table public.cohort_memberships enable row level security;
alter table public.cohort_incidents enable row level security;
alter table public.cohort_consent_events enable row level security;

revoke all on public.school_cohorts from public, anon;
revoke all on public.cohort_memberships from public, anon;
revoke all on public.cohort_incidents from public, anon;
revoke all on public.cohort_consent_events from public, anon;

grant select on public.school_cohorts to authenticated;
grant select, update on public.cohort_memberships to authenticated;
grant select, insert on public.cohort_incidents to authenticated;
grant select, insert on public.cohort_consent_events to authenticated;

-- school_cohorts: visible ONLY to active consented members of that exact cohort.
drop policy if exists school_cohorts_select_member on public.school_cohorts;
create policy school_cohorts_select_member
  on public.school_cohorts for select to authenticated
  using (pf_private.is_active_cohort_member(id, (select auth.uid())));

-- cohort_memberships: owner sees own row; scoped moderator sees same-cohort rows.
drop policy if exists cohort_memberships_select_scoped on public.cohort_memberships;
create policy cohort_memberships_select_scoped
  on public.cohort_memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or pf_private.is_cohort_moderator(cohort_id, (select auth.uid()))
  );

-- Members can ONLY withdraw themselves; never self-promote role or self-activate consent.
drop policy if exists cohort_memberships_withdraw_own on public.cohort_memberships;
create policy cohort_memberships_withdraw_own
  on public.cohort_memberships for update to authenticated
  using (user_id = (select auth.uid()) and status in ('pending', 'active'))
  with check (
    user_id = (select auth.uid())
    and status = 'withdrawn'
    and consent_status = 'withdrawn'
  );

-- cohort_incidents: active members can insert into own cohort only; ONLY same-cohort moderators can read.
drop policy if exists cohort_incidents_insert_member on public.cohort_incidents;
create policy cohort_incidents_insert_member
  on public.cohort_incidents for insert to authenticated
  with check (pf_private.is_active_cohort_member(cohort_id, (select auth.uid())));

drop policy if exists cohort_incidents_select_mod on public.cohort_incidents;
create policy cohort_incidents_select_mod
  on public.cohort_incidents for select to authenticated
  using (pf_private.is_cohort_moderator(cohort_id, (select auth.uid())));

-- cohort_consent_events: owner reads own or same-cohort mod; owner can insert requested/withdrawn only.
drop policy if exists cohort_consent_events_select_scoped on public.cohort_consent_events;
create policy cohort_consent_events_select_scoped
  on public.cohort_consent_events for select to authenticated
  using (
    user_id = (select auth.uid())
    or pf_private.is_cohort_moderator(cohort_id, (select auth.uid()))
  );

drop policy if exists cohort_consent_events_insert_own on public.cohort_consent_events;
create policy cohort_consent_events_insert_own
  on public.cohort_consent_events for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and event_type in ('requested', 'withdrawn')
  );
