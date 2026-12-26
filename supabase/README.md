# Supabase Setup (CHE-13)

PustakFlow stores **only** minimal account data in Postgres:

- `public.profiles` — private display name
- `public.user_preferences` — UI/explanation language (`en`, `kn`, `hi`)
- `public.learning_paths` — optional user-chosen learning paths (`role`, `steps[]`, `position`)
- `public.tour_progress` — versioned interactive reader tutorial checkpoint (`version`, `step`, `status`)

Documents, extracted text, titles, quiz content, mastery notes, and voice recordings stay strictly inside browser IndexedDB and never leave the device for Supabase.

## Local / Development Setup

1. Create a separate **development** Supabase project (do not point local dev at production).
2. Apply `supabase/migrations/20261226000001_accounts_schema.sql` using the Supabase CLI (`supabase db push`) or the SQL editor.
3. Verify RLS policies against a disposable dev database using `supabase/tests/accounts_rls.sql` (runs inside a transaction and rolls back).
4. Configure Google OAuth in the Supabase Dashboard (**Authentication → Providers → Google**) with minimal scopes (`openid email profile`).
5. Add exact allowed redirect URLs under **Authentication → URL Configuration**:
   - Local dev: `http://127.0.0.1:3101/auth/callback` and `http://localhost:3101/auth/callback`
   - Standard local port: `http://127.0.0.1:3000/auth/callback`
   - Production HTTPS domain (when authorized): `https://<your-domain>/auth/callback`
6. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to `.env.local` (never commit `.env.local` or any `service_role` key).

## When Supabase Is Unconfigured

Guest reading, local IndexedDB storage, appearance preferences, and study plans continue to work with zero errors. `/auth` shows an honest configuration notice and a **Continue as guest** path.
