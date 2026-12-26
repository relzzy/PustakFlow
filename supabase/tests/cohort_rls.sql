-- Verification script for CHE-44 isolated school cohort RLS (rolled back).
begin;

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-4000-8000-000000000e11', 'authenticated', 'authenticated', 'student-1@example.invalid'),
  ('00000000-0000-4000-8000-000000000e22', 'authenticated', 'authenticated', 'mod-1@example.invalid'),
  ('00000000-0000-4000-8000-000000000e33', 'authenticated', 'authenticated', 'student-2@example.invalid')
on conflict (id) do nothing;

insert into public.school_cohorts (id, label, active)
values
  ('00000000-0000-4000-8000-00000000c001', 'Synthetic Cohort Alpha', true),
  ('00000000-0000-4000-8000-00000000c002', 'Synthetic Cohort Beta', true);

insert into public.cohort_memberships (cohort_id, user_id, role, alias, consent_status, status)
values
  ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-000000000e11', 'student', 'LearnerA', 'granted', 'active'),
  ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-000000000e22', 'moderator', 'ModAlpha', 'granted', 'active'),
  ('00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-000000000e33', 'student', 'LearnerB', 'granted', 'active');

insert into public.cohort_incidents (cohort_id, reporter_ref, category, severity)
values
  ('00000000-0000-4000-8000-00000000c002', 'opaque-rep-b1', 'privacy', 'high');

-- 1. anon denied on all cohort tables.
set local role anon;
select set_config('request.jwt.claims', '{}', true);

do $$
begin
  perform 1 from public.school_cohorts;
  raise exception 'anon SELECT on school_cohorts should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  perform 1 from public.cohort_memberships;
  raise exception 'anon SELECT on cohort_memberships should fail';
exception when insufficient_privilege then null;
end $$;

do $$
begin
  perform 1 from public.cohort_incidents;
  raise exception 'anon SELECT on cohort_incidents should fail';
exception when insufficient_privilege then null;
end $$;

-- 2. Student A (Cohort Alpha) cannot see Cohort Beta, cannot read incidents, cannot self-promote.
reset role;
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000e11","role":"authenticated"}',
  true
);

do $$
begin
  if (select count(*) from public.school_cohorts) <> 1 then
    raise exception 'Student A should see only Cohort Alpha';
  end if;
  if (select count(*) from public.cohort_incidents) <> 0 then
    raise exception 'Student A must not read incidents';
  end if;
end $$;

-- Student A can file incident in Cohort Alpha, NOT in Cohort Beta.
insert into public.cohort_incidents (cohort_id, reporter_ref, category, severity)
values ('00000000-0000-4000-8000-00000000c001', 'opaque-rep-a1', 'harassment', 'standard');

do $$
begin
  insert into public.cohort_incidents (cohort_id, reporter_ref, category, severity)
  values ('00000000-0000-4000-8000-00000000c002', 'opaque-rep-cross', 'spam', 'low');
  raise exception 'Cross-cohort incident insert should fail';
exception when insufficient_privilege then null;
end $$;

-- Self-promotion to moderator must fail.
do $$
begin
  update public.cohort_memberships
  set role = 'moderator'
  where cohort_id = '00000000-0000-4000-8000-00000000c001'
    and user_id = '00000000-0000-4000-8000-000000000e11';
  raise exception 'Student self-promotion should fail';
exception when insufficient_privilege then null;
end $$;

-- 3. Moderator of Cohort Alpha sees ONLY Cohort Alpha incidents (not Beta).
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000e22","role":"authenticated"}',
  true
);

do $$
begin
  if (select count(*) from public.cohort_incidents) <> 1 then
    raise exception 'Mod Alpha should see only 1 Alpha incident';
  end if;
  if exists (
    select 1 from public.cohort_incidents where cohort_id = '00000000-0000-4000-8000-00000000c002'
  ) then
    raise exception 'Cross-cohort incident leaked to Mod Alpha';
  end if;
end $$;

-- 4. Student A withdraws consent and immediately loses visibility of Cohort Alpha.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000e11","role":"authenticated"}',
  true
);

update public.cohort_memberships
set status = 'withdrawn', consent_status = 'withdrawn'
where cohort_id = '00000000-0000-4000-8000-00000000c001'
  and user_id = '00000000-0000-4000-8000-000000000e11';

insert into public.cohort_consent_events (cohort_id, user_id, event_type)
values ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-000000000e11', 'withdrawn');

do $$
begin
  if (select count(*) from public.school_cohorts) <> 0 then
    raise exception 'Withdrawn student must lose cohort visibility immediately';
  end if;
end $$;

rollback;
