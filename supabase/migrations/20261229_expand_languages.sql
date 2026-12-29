-- PustakFlow: Expand supported explanation/study languages from 3 (en, kn, hi)
-- to all 11 Sarvam-supported languages (en, hi, bn, ta, te, kn, ml, mr, gu, pa, od).
-- Idempotent: dynamically drops any prior check constraint on the target columns.

do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.user_preferences'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%language%'
  loop
    execute format('alter table public.user_preferences drop constraint %I', c.conname);
  end loop;

  alter table public.user_preferences
    add constraint user_preferences_language_check
    check (language in ('en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od'));

  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.privacy_settings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%explanation_language%'
  loop
    execute format('alter table public.privacy_settings drop constraint %I', c.conname);
  end loop;

  alter table public.privacy_settings
    add constraint privacy_settings_explanation_language_check
    check (explanation_language in ('en', 'hi', 'bn', 'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'od'));
end
$$;
