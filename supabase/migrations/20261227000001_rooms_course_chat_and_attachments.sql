-- PustakFlow CHE-50: Track-matched Live Rooms metadata and private image/PDF attachments.
-- Builds on CHE-37 (20261226000003_rooms_schema.sql) and keeps adult rooms strictly
-- isolated from minor/school cohorts (CHE-44).
-- Attachments stay in a private Supabase Storage bucket with short-lived signed URLs only.
-- Rollback:
--   drop policy if exists room_attachments_bucket_delete on storage.objects;
--   drop policy if exists room_attachments_bucket_insert on storage.objects;
--   drop policy if exists room_attachments_bucket_select on storage.objects;
--   drop table if exists public.room_attachments;
--   alter table public.room_messages drop column if exists has_attachments;
--   alter table public.rooms
--     drop column if exists track_key,
--     drop column if exists subject,
--     drop column if exists board,
--     drop column if exists class_level,
--     drop column if exists stream,
--     drop column if exists semester,
--     drop column if exists language,
--     drop column if exists topic_summary,
--     drop column if exists audience,
--     drop column if exists auto_join_eligible;

alter table public.rooms
  add column if not exists track_key text check (track_key is null or char_length(track_key) <= 160),
  add column if not exists subject text check (subject is null or char_length(subject) <= 80),
  add column if not exists board text check (board is null or char_length(board) <= 64),
  add column if not exists class_level text check (class_level is null or char_length(class_level) <= 32),
  add column if not exists stream text check (stream is null or char_length(stream) <= 64),
  add column if not exists semester integer check (semester is null or semester between 1 and 12),
  add column if not exists language text check (language is null or char_length(language) <= 16),
  add column if not exists topic_summary text check (topic_summary is null or char_length(topic_summary) <= 240),
  add column if not exists audience text not null default 'adult_room'
    check (audience in ('adult_room', 'school_cohort')),
  add column if not exists auto_join_eligible boolean not null default false;

create index if not exists rooms_track_key_idx
  on public.rooms (track_key)
  where archived = false and track_key is not null;

alter table public.room_messages
  add column if not exists has_attachments boolean not null default false;

-- Allow attachment-only messages (empty body only when has_attachments = true).
alter table public.room_messages
  drop constraint if exists room_messages_body_check;
alter table public.room_messages
  add constraint room_messages_body_check
  check (
    (has_attachments = false and char_length(btrim(body)) between 1 and 1200)
    or (has_attachments = true and char_length(body) <= 1200)
  );

create table if not exists public.room_attachments (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  message_id uuid references public.room_messages (id) on delete set null,
  uploader_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('image', 'pdf')),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  original_filename text not null check (char_length(btrim(original_filename)) between 1 and 120),
  storage_path text not null unique check (char_length(storage_path) between 1 and 256),
  byte_size integer not null check (
    (kind = 'image' and byte_size between 1 and 5242880)
    or (kind = 'pdf' and byte_size between 1 and 15728640)
  ),
  sha256 text not null check (char_length(sha256) = 64),
  created_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index if not exists room_attachments_room_message_idx
  on public.room_attachments (room_id, message_id)
  where deleted_at is null;

create index if not exists room_attachments_uploader_pending_idx
  on public.room_attachments (uploader_id, room_id)
  where message_id is null and deleted_at is null;

alter table public.room_attachments enable row level security;

revoke all on public.room_attachments from public, anon, authenticated;
grant select, insert, update on public.room_attachments to authenticated;

-- room_attachments: active verified-adult members may view non-deleted attachments in their room.
drop policy if exists room_attachments_select_member on public.room_attachments;
create policy room_attachments_select_member
  on public.room_attachments for select to authenticated
  using (
    deleted_at is null
    and pf_private.is_active_member(room_id, (select auth.uid()))
    and not exists (
      select 1 from public.room_user_blocks b
      where b.blocker_id = (select auth.uid()) and b.blocked_id = uploader_id
    )
  );

-- Only active non-muted verified-adult members can create their own unattached upload records.
drop policy if exists room_attachments_insert_member on public.room_attachments;
create policy room_attachments_insert_member
  on public.room_attachments for insert to authenticated
  with check (
    (select auth.uid()) = uploader_id
    and message_id is null
    and deleted_at is null
    and pf_private.is_active_member(room_id, (select auth.uid()))
    and exists (
      select 1 from public.room_memberships m
      where m.room_id = room_attachments.room_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and (m.muted_until is null or m.muted_until <= timezone('utc', now()))
    )
  );

-- Uploader can attach their own pending upload to a message or soft-delete it;
-- room moderators can soft-delete any attachment in their room.
drop policy if exists room_attachments_update_owner_or_mod on public.room_attachments;
create policy room_attachments_update_owner_or_mod
  on public.room_attachments for update to authenticated
  using (
    (select auth.uid()) = uploader_id
    or pf_private.is_room_moderator(room_id, (select auth.uid()))
  )
  with check (
    (select auth.uid()) = uploader_id
    or (pf_private.is_room_moderator(room_id, (select auth.uid())) and deleted_at is not null)
  );

-- Private Supabase Storage bucket for room attachments (no public URLs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'room-attachments',
  'room-attachments',
  false,
  15728640,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 15728640,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- Storage object path convention: <roomId>/<uploaderId>/<attachmentId>.<ext>
drop policy if exists room_attachments_bucket_select on storage.objects;
create policy room_attachments_bucket_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'room-attachments'
    and pf_private.is_active_member(((storage.foldername(name))[1])::uuid, (select auth.uid()))
  );

drop policy if exists room_attachments_bucket_insert on storage.objects;
create policy room_attachments_bucket_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'room-attachments'
    and (storage.foldername(name))[2] = ((select auth.uid()))::text
    and pf_private.is_active_member(((storage.foldername(name))[1])::uuid, (select auth.uid()))
  );

drop policy if exists room_attachments_bucket_delete on storage.objects;
create policy room_attachments_bucket_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'room-attachments'
    and (
      (storage.foldername(name))[2] = ((select auth.uid()))::text
      or pf_private.is_room_moderator(((storage.foldername(name))[1])::uuid, (select auth.uid()))
    )
  );
