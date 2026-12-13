# Superseded interim hotfixes — do not restore to `supabase/migrations/`

**Date archived:** 2026-12-13

## What these are

`20261025173751_fix_channels_rls_infinite_recursion.sql` was an emergency
hotfix applied directly against the live project on 2026-10-25 (same day,
later timestamp) to stop Chat returning HTTP 500 (`42P17` infinite
recursion). `20261213035228_drop_superseded_is_channel_member_overload.sql`
later cleaned up the two-argument helper function that fix introduced, once
it became unused.

## Why they're archived, not just left in `supabase/migrations/`

Both files' *effects on the live database* are already fully superseded by
`20261025100100_channel_membership_access.sql`, which defines a more
complete membership model using a different (one-argument)
`is_channel_member`. That's fine on its own — but these two files' **real
applied timestamps** (`20261025173751` and `20261213035228`) sort **after**
`20261025100100` alphabetically, even though `20261025100100` was actually
the one that superseded them in practice.

Left in `supabase/migrations/`, a fresh rebuild (`supabase db reset`, the
PGlite-based test harness in `supabase/tests/`, or disaster recovery) would
replay them in filename order: `100100` first (correct, complete policies),
then `173751` **overwrites** those same policies with the old two-argument
version, then `035228` **drops the function `173751` just recreated**,
leaving the channels/messages policies referencing a function that no
longer exists. This broke `npm test` (47 of 104 tests failed) the moment
both files were added — caught immediately by the real test suite, which is
exactly what it's for.

## What to do with them

Nothing — they're historically accurate records of what was actually run
against the live project, in order, but must never be replayed. Do not move
them back into `supabase/migrations/`. If the migration-reconciliation
baseline work in `docs/MIGRATION_RECONCILIATION.md` §9 is ever executed, a
clean baseline dump replaces the need for these entirely.
