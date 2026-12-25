# Backup & Recovery

**Correction, 2026-12-25.** Earlier versions of this page said the test suite
rebuilds the database from an empty Postgres. That was wrong. The tests load
`supabase/tests/fixtures/live_baseline.sql`, a hand-made copy of the live
structure as of October 2026, and then apply every migration newer than
`20261007163127`. So:

- **Proven on every test run:** the newer migrations apply cleanly, in order,
  on top of that copy.
- **Not proven:** that this repository alone can recreate the live database.
  The copy holds the tables and rules the tests need, not everything.

A dump of the live structure (below) is the only complete source.

## Copy made on 2026-12-25

The schema `backup_20261225`, inside the live database, holds the rows as they
were before the December changes. It helps undo a mistake in the data. It does
not help if the whole project is lost, and it cannot bring back deleted
logins. No app user can read it. Remove it once it is no longer wanted.

## Current state: no managed backups exist

The Supabase organization (`mnzkyjcdyouvmbftivnp`, "Taviswhite's Org") is on
the **Free** plan. Supabase's Free plan does **not** include:
- Automated daily backups
- Point-in-Time Recovery (PITR)

**This means: if the production database (`tlvtqddkoqljabjvythl`) were lost,
corrupted, or had data destructively deleted today, there is currently no
Supabase-managed backup to restore from.** This is a real gap, not just a
documentation gap, and is the most important finding in this section.

### What upgrading would add (owner decision — has a monthly cost)
- **Pro plan** ($25/mo base): daily backups retained for 7 days
- **PITR add-on** (additional cost on top of Pro): continuous backup,
  restore to any point within the retention window (1–28 days depending on
  tier)

This is listed here as information, not a recommendation to necessarily
upgrade — that's a cost/risk tradeoff only the owner can make.

## What recovery actually looks like today, without managed backups

Two independent things matter for recovery: the **schema** (tables, RLS,
functions, triggers) and the **data** (real rows: members, events, messages,
etc.). They need different strategies.

### 1. Schema recovery — migration history (verified working today)

As of this session, `supabase/migrations/` is in a materially better state
than it was: see `docs/MIGRATION_RECONCILIATION.md` for the full history,
and `docs/REMEDIATION_TRACKER.md` for the 2026-12-12 update. Concretely,
**today I applied all 8 pending migrations (`20261025100000`–`100700`) to
the live project, in order, from a cold state (the project had been paused),
and every one succeeded** — that's a real, if partial, piece of evidence
that the current migration set applies cleanly in sequence against a schema
matching what's already live.

**What this does NOT prove:** that the full migration history (`000` through
the latest) can rebuild the schema from a genuinely *empty* Postgres
database. The repo's migration folder mixes CLI-visible timestamped files
with ~70 untimestamped legacy files that the Supabase CLI silently skips
(see `docs/MIGRATION_RECONCILIATION.md` §1) — meaning a true `supabase db
reset` from scratch today would **not** reproduce the live schema exactly.
That reconciliation doc's §9 "Proposed plan for a reproducible history"
(dumping a clean baseline from the live schema) is the fix for this, and it
has **not** been executed — it requires owner approval because it rewrites
migration history (see that doc for the exact commands and why each step
needs sign-off).

**Bottom line on schema recovery:** partially reliable today via replaying
the timestamped migrations against a database that already has the older
untimestamped schema in place (which is what actually exists in production).
**Not yet reliable** for rebuilding from a truly empty database. Fixing that
fully is the Step 2/3/4 baseline work in `MIGRATION_RECONCILIATION.md`,
which needs its own dedicated approved session.

### 2. Data recovery — no automated mechanism exists; manual export is possible

Real member/event/message/document data has **no automated backup today**.
The only way to get a point-in-time copy of the data right now is a manual
logical dump, which the owner (or a future session, with credentials) can
run:

```bash
# Requires the Supabase CLI linked to the project, or a direct Postgres
# connection string from Supabase Dashboard -> Project Settings -> Database.
supabase link --project-ref tlvtqddkoqljabjvythl
supabase db dump -f schema_$(date +%Y%m%d).sql
supabase db dump --data-only -f data_$(date +%Y%m%d).sql
```

Keep both files outside this repository: it is public, and the data is private.

This was **not** run during this session — it requires either the Supabase
CLI authenticated locally (not available to this session; only the
management-API-backed MCP tools were available, which do not include a raw
`pg_dump`/data-export capability) or a direct Postgres connection string,
which is a credential this session does not have and should not request.

**Recommended immediate action (owner-dependent, no cost):** run the
`supabase db dump --data-only` command above periodically (e.g. weekly) and
store the output somewhere durable (not in this git repo — it would contain
real member PII). This costs nothing and closes the data-recovery gap
without needing a plan upgrade.

## Storage (avatars, documents, chapter-media, chapter-feed, task-files)

Supabase Storage files are **not** included in `db dump` and have no
separate backup mechanism on the Free plan either. If file loss matters,
periodic manual export of the storage buckets (via the Supabase CLI or
dashboard) is the only option today.

## What I recommend, in priority order

1. **(No cost, do first)** Start running manual `supabase db dump` exports
   on a regular cadence and store them outside this repo.
2. **(No cost, needs its own session)** Execute the migration-reconciliation
   baseline plan (`docs/MIGRATION_RECONCILIATION.md` §9) so the schema is
   provably reproducible from an empty database, not just from the live
   project's current state.
3. **(Has a monthly cost, owner decision)** Consider the Pro plan + PITR if
   the chapter's real member/event/document data reaches a point where
   losing days of it would be a serious problem. This is a judgment call
   about how much risk is acceptable at the current scale, not something I
   can decide.

## What was and wasn't verified this session

- ✅ Verified: applying the current timestamped migration set, in order,
  against the live project succeeds cleanly (done as part of today's
  deployment, not a separate drill).
- ⚠️ Partly verified (via `npm test`): the newer migrations replay cleanly on top
  of the saved copy of the live structure. Not a rebuild from empty. This caught and
  led to fixing a real reproducibility bug the same day (two migrations
  that replayed in the wrong order relative to an already-superseding one —
  see `docs/MIGRATION_RECONCILIATION.md`).
- ❌ Not verified: an actual data-restore drill (no data export exists yet
  to restore from — see "Data recovery" above). The test
  run above starts without data, so it says nothing about recovering real
  member, event or document data.
