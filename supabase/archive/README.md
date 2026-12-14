# Archived SQL (do not apply)

These files are earlier drafts of `migrations/20261119_user_management_hardening_v3.sql`
(Revision 7). They are kept for history only.

- `20261119_user_management_hardening.sql` (first draft) fails on a database that already
  has the base schema: "cannot change name of input parameter target_company_id".
- `20261119_user_management_hardening_v2.sql` (Revision 5) creates `user_role_history`
  without the `action` column. v3 then skips the table (`create table if not exists`),
  and every user creation fails with "column action does not exist".

The migration chain is `supabase/migrations/`, applied in file-name order
(`supabase db reset` applies it to an empty database, then `supabase/seed.sql`):

1. `20261117_base_schema.sql` (was `supabase/schema.sql`)
2. `20261118_production_security_hardening.sql` (Revision 4, was `supabase/production-security-hardening.sql`)
3. `20261119_user_management_hardening_v3.sql` (Revision 7)
4. `20261214_audit_actor.sql`

The v3 rollback script is `supabase/20261119_user_management_hardening_v3_rollback.sql`.
It is outside `migrations/` on purpose: inside, the CLI would apply it right after v3.
