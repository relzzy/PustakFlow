-- PustakFlow CHE-13: Accounts, private preferences, learning paths, and tour progress.
-- Privacy boundary: NO documents, extracts, titles, quiz content, or voice records belong in Postgres.
-- All tables enforce owner-only Row Level Security keyed to auth.uid().

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 120),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  language text not null default 'en' check (language in ('en', 'kn', 'hi')),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (char_length(btrim(role)) between 1 and 80),
  steps text[] not null default '{}' check (cardinality(steps) <= 12),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists learning_paths_user_position_idx
  on public.learning_paths (user_id, position, created_at);

create table if not exists public.tour_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  version integer not null check (version > 0),
  step text not null check (char_length(btrim(step)) between 1 and 80),
  status text not null check (status in ('active', 'skipped', 'complete')),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, version)
);

-- Keep updated_at server-managed without relying on mutable client timestamps.
create or replace function public.pf_touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.pf_touch_updated_at();

drop trigger if exists user_preferences_touch_updated_at on public.user_preferences;
create trigger user_preferences_touch_updated_at
  before update on public.user_preferences
  for each row execute function public.pf_touch_updated_at();

drop trigger if exists learning_paths_touch_updated_at on public.learning_paths;
create trigger learning_paths_touch_updated_at
  before update on public.learning_paths
  for each row execute function public.pf_touch_updated_at();

drop trigger if exists tour_progress_touch_updated_at on public.tour_progress;
create trigger tour_progress_touch_updated_at
  before update on public.tour_progress
  for each row execute function public.pf_touch_updated_at();

-- Enable Row Level Security on every exposed table.
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.learning_paths enable row level security;
alter table public.tour_progress enable row level security;

-- Lock down default grants: no anonymous access, minimal privileges for authenticated owners.
revoke all on public.profiles from public, anon;
revoke all on public.user_preferences from public, anon;
revoke all on public.learning_paths from public, anon;
revoke all on public.tour_progress from public, anon;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;
grant select, insert, update, delete on public.learning_paths to authenticated;
grant select, insert, update, delete on public.tour_progress to authenticated;

-- profiles policies
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own
  on public.profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

-- user_preferences policies
drop policy if exists user_preferences_select_own on public.user_preferences;
create policy user_preferences_select_own
  on public.user_preferences for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists user_preferences_insert_own on public.user_preferences;
create policy user_preferences_insert_own
  on public.user_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists user_preferences_update_own on public.user_preferences;
create policy user_preferences_update_own
  on public.user_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists user_preferences_delete_own on public.user_preferences;
create policy user_preferences_delete_own
  on public.user_preferences for delete to authenticated
  using ((select auth.uid()) = user_id);

-- learning_paths policies
drop policy if exists learning_paths_select_own on public.learning_paths;
create policy learning_paths_select_own
  on public.learning_paths for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists learning_paths_insert_own on public.learning_paths;
create policy learning_paths_insert_own
  on public.learning_paths for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists learning_paths_update_own on public.learning_paths;
create policy learning_paths_update_own
  on public.learning_paths for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists learning_paths_delete_own on public.learning_paths;
create policy learning_paths_delete_own
  on public.learning_paths for delete to authenticated
  using ((select auth.uid()) = user_id);

-- tour_progress policies
drop policy if exists tour_progress_select_own on public.tour_progress;
create policy tour_progress_select_own
  on public.tour_progress for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists tour_progress_insert_own on public.tour_progress;
create policy tour_progress_insert_own
  on public.tour_progress for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists tour_progress_update_own on public.tour_progress;
create policy tour_progress_update_own
  on public.tour_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists tour_progress_delete_own on public.tour_progress;
create policy tour_progress_delete_own
  on public.tour_progress for delete to authenticated
  using ((select auth.uid()) = user_id);
