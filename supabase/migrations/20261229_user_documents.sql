-- PustakFlow: Private owner-scoped user documents (PDF & TXT) storage and metadata.
-- Security boundary: Strictly owner-scoped (auth.uid() = owner_id). No public URLs,
-- no cross-user listing or access, no anonymous grants.
-- Idempotent: Safe to re-run without dropping existing data.
-- Rollback:
--   drop policy if exists user_documents_bucket_delete on storage.objects;
--   drop policy if exists user_documents_bucket_update on storage.objects;
--   drop policy if exists user_documents_bucket_insert on storage.objects;
--   drop policy if exists user_documents_bucket_select on storage.objects;
--   drop table if exists public.user_documents;

-- Ensure shared updated_at trigger helper exists (matches accounts schema).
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

create table if not exists public.user_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_doc_id text check (
    client_doc_id is null
    or (
      char_length(btrim(client_doc_id)) between 1 and 128
      and client_doc_id ~ '^[A-Za-z0-9._:-]+$'
    )
  ),
  title text not null check (char_length(btrim(title)) between 1 and 240),
  original_filename text not null check (char_length(btrim(original_filename)) between 1 and 160),
  kind text not null check (kind in ('PDF', 'TXT')),
  mime_type text not null check (
    (kind = 'PDF' and mime_type = 'application/pdf')
    or (kind = 'TXT' and mime_type = 'text/plain')
  ),
  storage_path text not null unique check (
    storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|txt)$'
    and split_part(storage_path, '/', 1) = owner_id::text
  ),
  byte_size integer not null check (byte_size between 1 and 26214400),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  page_count integer check (page_count is null or page_count >= 0),
  excerpt text check (excerpt is null or char_length(excerpt) <= 600),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists user_documents_owner_created_idx
  on public.user_documents (owner_id, created_at desc);

create unique index if not exists user_documents_owner_client_doc_idx
  on public.user_documents (owner_id, client_doc_id)
  where client_doc_id is not null;

create index if not exists user_documents_owner_sha256_idx
  on public.user_documents (owner_id, sha256);

drop trigger if exists user_documents_touch_updated_at on public.user_documents;
create trigger user_documents_touch_updated_at
  before update on public.user_documents
  for each row execute function public.pf_touch_updated_at();

alter table public.user_documents enable row level security;

revoke all on public.user_documents from public, anon;
grant select, insert, update, delete on public.user_documents to authenticated;

drop policy if exists user_documents_select_own on public.user_documents;
create policy user_documents_select_own
  on public.user_documents for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists user_documents_insert_own on public.user_documents;
create policy user_documents_insert_own
  on public.user_documents for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists user_documents_update_own on public.user_documents;
create policy user_documents_update_own
  on public.user_documents for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists user_documents_delete_own on public.user_documents;
create policy user_documents_delete_own
  on public.user_documents for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- Private Supabase Storage bucket for personal study documents (25 MB cap, PDF/TXT only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-documents',
  'user-documents',
  false,
  26214400,
  array['application/pdf', 'text/plain']
)
on conflict (id) do update
set public = false,
    file_size_limit = 26214400,
    allowed_mime_types = array['application/pdf', 'text/plain'];

-- Storage object path convention: <ownerId>/<documentId>.<pdf|txt>
drop policy if exists user_documents_bucket_select on storage.objects;
create policy user_documents_bucket_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'user-documents'
    and array_length(storage.foldername(name), 1) = 1
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = ((select auth.uid()))::text
  );

drop policy if exists user_documents_bucket_insert on storage.objects;
create policy user_documents_bucket_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'user-documents'
    and array_length(storage.foldername(name), 1) = 1
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = ((select auth.uid()))::text
  );

drop policy if exists user_documents_bucket_update on storage.objects;
create policy user_documents_bucket_update
  on storage.objects for update to authenticated
  using (
    bucket_id = 'user-documents'
    and array_length(storage.foldername(name), 1) = 1
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = ((select auth.uid()))::text
  )
  with check (
    bucket_id = 'user-documents'
    and array_length(storage.foldername(name), 1) = 1
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = ((select auth.uid()))::text
  );

drop policy if exists user_documents_bucket_delete on storage.objects;
create policy user_documents_bucket_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'user-documents'
    and array_length(storage.foldername(name), 1) = 1
    and position('..' in name) = 0
    and (storage.foldername(name))[1] = ((select auth.uid()))::text
  );
