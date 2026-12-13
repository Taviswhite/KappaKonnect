# Repo-only migrations — never applied, never re-run

These 7 files exist only in git history; they were never part of the live
project's migration history (`supabase_migrations.schema_migrations`), per
`docs/MIGRATION_RECONCILIATION.md` (2026-10-25 reconciliation pass).

Moved out of `supabase/migrations/` on 2026-12-12 so `supabase db push`
cannot accidentally execute them. 4 of the 7 have effects already present
live under different definitions (safe to ignore); 3 (`20260113023130`,
`20260126120200`, `20260126130000`) would **reopen fixed vulnerabilities**
if ever applied — the private-channel/message read leak, unrestricted
document visibility, and a permissive document-creation policy.

Do not move these back into `supabase/migrations/` and do not run them by
hand against the live project. See `docs/MIGRATION_RECONCILIATION.md` §4
for the full file-by-file analysis.
