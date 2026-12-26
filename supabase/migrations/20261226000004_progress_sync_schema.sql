-- PustakFlow CHE-32: Owner-only privacy settings, allowlisted progress sync, and account deletion requests.
-- Privacy boundary: ZERO book titles, content, filenames, file hashes, audio, transcripts, answers, or concept labels.
-- Rollback:
--   drop table if exists public.account_deletion_requests;
--   drop table if exists public.progress_sync_events;
--   drop table if exists public.privacy_settings;

create table if not exists public.privacy_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  memory_paused boolean not null default false,
  clear_on_sign_out boolean not null default true,
  opt_in_progress_sync boolean not null default false,
  cloud_personalization_allowed boolean not null default false check (cloud_personalization_allowed = false),
  explanation_language text not null default 'en' check (explanation_language in ('en', 'kn', 'hi')),
  level text not null default 'standard' check (level in ('simple', 'standard', 'deep')),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists privacy_settings_touch_updated_at on public.privacy_settings;
create trigger privacy_settings_touch_updated_at
  before update on public.privacy_settings
  for each row execute function public.pf_touch_updated_at();

create table if not exists public.progress_sync_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id text not null check (char_length(btrim(event_id)) between 1 and 128),
  schema_version integer not null check (schema_version = 1),
  device_id text not null check (char_length(btrim(device_id)) between 1 and 128),
  document_ref text not null check (char_length(btrim(document_ref)) between 1 and 128),
  kind text not null check (kind in ('progress', 'tombstone', 'relink')),
  position jsonb check (
    position is null
    or (
      jsonb_typeof(position) = 'object'
      and position <@ jsonb_build_object(
        'page', position->'page',
        'offset', position->'offset',
        'mode', position->'mode',
        'zoom', position->'zoom'
      )
      and (not (position ? 'page') or jsonb_typeof(position->'page') = 'number')
      and (not (position ? 'offset') or jsonb_typeof(position->'offset') = 'number')
      and (not (position ? 'mode') or (position->>'mode' in ('Original', 'Reading')))
      and (not (position ? 'zoom') or jsonb_typeof(position->'zoom') = 'number')
    )
  ),
  due_at bigint,
  updated_at bigint not null check (updated_at >= 0),
  deleted boolean not null default false,
  relink_of text check (relink_of is null or char_length(btrim(relink_of)) between 1 and 128),
  approved_fields text[] not null default '{}' check (approved_fields <@ array['position', 'dueAt']::text[]),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, event_id)
);

create index if not exists progress_sync_events_user_doc_idx
  on public.progress_sync_events (user_id, document_ref, updated_at desc);

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  requested_at timestamptz not null default timezone('utc', now()),
  reauthenticated_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'cancelled', 'completed')),
  note text check (note is null or char_length(note) <= 200)
);

create index if not exists account_deletion_requests_user_idx
  on public.account_deletion_requests (user_id, requested_at desc);

alter table public.privacy_settings enable row level security;
alter table public.progress_sync_events enable row level security;
alter table public.account_deletion_requests enable row level security;

revoke all on public.privacy_settings from public, anon;
revoke all on public.progress_sync_events from public, anon;
revoke all on public.account_deletion_requests from public, anon;

grant select, insert, update, delete on public.privacy_settings to authenticated;
grant select, insert, update, delete on public.progress_sync_events to authenticated;
grant select, insert, update on public.account_deletion_requests to authenticated;

-- privacy_settings owner-only policies
drop policy if exists privacy_settings_select_own on public.privacy_settings;
create policy privacy_settings_select_own
  on public.privacy_settings for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists privacy_settings_insert_own on public.privacy_settings;
create policy privacy_settings_insert_own
  on public.privacy_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists privacy_settings_update_own on public.privacy_settings;
create policy privacy_settings_update_own
  on public.privacy_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists privacy_settings_delete_own on public.privacy_settings;
create policy privacy_settings_delete_own
  on public.privacy_settings for delete to authenticated
  using ((select auth.uid()) = user_id);

-- progress_sync_events owner-only policies
drop policy if exists progress_sync_events_select_own on public.progress_sync_events;
create policy progress_sync_events_select_own
  on public.progress_sync_events for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists progress_sync_events_insert_own on public.progress_sync_events;
create policy progress_sync_events_insert_own
  on public.progress_sync_events for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists progress_sync_events_update_own on public.progress_sync_events;
create policy progress_sync_events_update_own
  on public.progress_sync_events for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists progress_sync_events_delete_own on public.progress_sync_events;
create policy progress_sync_events_delete_own
  on public.progress_sync_events for delete to authenticated
  using ((select auth.uid()) = user_id);

-- account_deletion_requests owner-only policies
drop policy if exists account_deletion_requests_select_own on public.account_deletion_requests;
create policy account_deletion_requests_select_own
  on public.account_deletion_requests for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists account_deletion_requests_insert_own on public.account_deletion_requests;
create policy account_deletion_requests_insert_own
  on public.account_deletion_requests for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'pending');

drop policy if exists account_deletion_requests_update_own on public.account_deletion_requests;
create policy account_deletion_requests_update_own
  on public.account_deletion_requests for update to authenticated
  using ((select auth.uid()) = user_id and status = 'pending')
  with check ((select auth.uid()) = user_id and status in ('pending', 'cancelled'));
