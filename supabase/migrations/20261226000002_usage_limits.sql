-- PustakFlow CHE-23: Durable atomic Sarvam usage limits across hosted workers.
-- Server-only tables (service_role access only). Zero document content or prompts stored.

create table if not exists public.sarvam_usage_windows (
  bucket text not null,
  window_kind text not null check (window_kind in ('minute', 'hour')),
  window_start bigint not null,
  used_units integer not null default 0 check (used_units >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (bucket, window_kind, window_start)
);

create table if not exists public.sarvam_usage_leases (
  lease_id uuid primary key default gen_random_uuid(),
  bucket text not null,
  expires_at bigint not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists sarvam_usage_leases_bucket_exp_idx
  on public.sarvam_usage_leases (bucket, expires_at);

alter table public.sarvam_usage_windows enable row level security;
alter table public.sarvam_usage_leases enable row level security;

revoke all on public.sarvam_usage_windows from public, anon, authenticated;
revoke all on public.sarvam_usage_leases from public, anon, authenticated;

-- Atomically checks per-minute window, concurrency lease cap, and optional hourly units.
create or replace function public.pf_reserve_usage(
  p_bucket text,
  p_now_ms bigint,
  p_per_minute_limit integer,
  p_max_concurrent integer,
  p_lease_ttl_ms integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min_start bigint := (p_now_ms / 60000) * 60000;
  v_used integer := 0;
  v_active integer := 0;
  v_lease_id uuid;
begin
  -- Serialize concurrent checks for this bucket inside the transaction.
  perform pg_advisory_xact_lock(hashtextextended(p_bucket, 23));

  delete from public.sarvam_usage_leases
  where bucket = p_bucket and expires_at <= p_now_ms;

  select count(*) into v_active
  from public.sarvam_usage_leases
  where bucket = p_bucket and expires_at > p_now_ms;

  if v_active >= p_max_concurrent then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'concurrent',
      'retryAfterSeconds', 5
    );
  end if;

  insert into public.sarvam_usage_windows (bucket, window_kind, window_start, used_units)
  values (p_bucket, 'minute', v_min_start, 0)
  on conflict (bucket, window_kind, window_start) do nothing;

  select used_units into v_used
  from public.sarvam_usage_windows
  where bucket = p_bucket and window_kind = 'minute' and window_start = v_min_start
  for update;

  if v_used + 1 > p_per_minute_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'per-minute',
      'retryAfterSeconds', greatest(1, ceil(((v_min_start + 60000) - p_now_ms)::numeric / 1000)::integer)
    );
  end if;

  update public.sarvam_usage_windows
  set used_units = used_units + 1, updated_at = timezone('utc', now())
  where bucket = p_bucket and window_kind = 'minute' and window_start = v_min_start;

  insert into public.sarvam_usage_leases (bucket, expires_at)
  values (p_bucket, p_now_ms + p_lease_ttl_ms)
  returning lease_id into v_lease_id;

  delete from public.sarvam_usage_windows
  where bucket = p_bucket and window_kind = 'minute' and window_start < v_min_start - 300000;

  return jsonb_build_object(
    'allowed', true,
    'leaseId', v_lease_id,
    'expiresAt', p_now_ms + p_lease_ttl_ms
  );
end;
$$;

create or replace function public.pf_release_usage(p_lease_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.sarvam_usage_leases where lease_id = p_lease_id;
end;
$$;

create or replace function public.pf_consume_usage(
  p_bucket text,
  p_now_ms bigint,
  p_units integer,
  p_hourly_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hour_start bigint := (p_now_ms / 3600000) * 3600000;
  v_used integer := 0;
begin
  if p_units <= 0 then
    return jsonb_build_object('allowed', true, 'remainingHourly', p_hourly_limit);
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_bucket, 24));

  insert into public.sarvam_usage_windows (bucket, window_kind, window_start, used_units)
  values (p_bucket, 'hour', v_hour_start, 0)
  on conflict (bucket, window_kind, window_start) do nothing;

  select used_units into v_used
  from public.sarvam_usage_windows
  where bucket = p_bucket and window_kind = 'hour' and window_start = v_hour_start
  for update;

  if v_used + p_units > p_hourly_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'hourly',
      'remainingHourly', greatest(0, p_hourly_limit - v_used),
      'retryAfterSeconds', greatest(1, ceil(((v_hour_start + 3600000) - p_now_ms)::numeric / 1000)::integer)
    );
  end if;

  update public.sarvam_usage_windows
  set used_units = used_units + p_units, updated_at = timezone('utc', now())
  where bucket = p_bucket and window_kind = 'hour' and window_start = v_hour_start;

  delete from public.sarvam_usage_windows
  where bucket = p_bucket and window_kind = 'hour' and window_start < v_hour_start - 86400000;

  return jsonb_build_object(
    'allowed', true,
    'remainingHourly', greatest(0, p_hourly_limit - (v_used + p_units))
  );
end;
$$;

revoke all on function public.pf_reserve_usage(text, bigint, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.pf_release_usage(uuid) from public, anon, authenticated;
revoke all on function public.pf_consume_usage(text, bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.pf_reserve_usage(text, bigint, integer, integer, integer) to service_role;
grant execute on function public.pf_release_usage(uuid) to service_role;
grant execute on function public.pf_consume_usage(text, bigint, integer, integer) to service_role;
