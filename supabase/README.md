# TRACE AI — Supabase Database Setup

## Option A: Supabase CLI
1. Install the Supabase CLI and link your project:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   ```
2. Push migrations:
   ```bash
   npx supabase db push
   ```

## Option B: Supabase Dashboard SQL Editor
Run the migration files in exact order in **SQL Editor**:
1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_policies.sql`
3. `supabase/migrations/0003_storage_and_realtime.sql`

## Secure Initial Admin Bootstrap
1. Sign up the administrator account through the TRACE AI UI first.
2. In the **Supabase SQL Editor**, run the restricted one-time bootstrap function:
   ```sql
   SELECT public.bootstrap_admin('your-admin@example.com');
   ```
   - `bootstrap_admin` can only be executed by `postgres` / `service_role` (revoked from `PUBLIC`, `anon`, and `authenticated`).
   - It only succeeds once when zero admins exist, and records an entry in `public.admin_audit_logs`.
   - Direct client updates to `role` or `is_suspended` remain blocked by RLS and `protect_profile_privileged_fields()`.
