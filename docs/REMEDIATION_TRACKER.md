# KappaKonnect remediation tracker

Baseline: `KAPPAKONNECT_AUDIT.md` (2026-10-25). Live project: `tlvtqddkoqljabjvythl`.

## 2026-12-12 update — deployed

Everything below the original "local only" note (SEC-1 through SEC-10, FUNC-1
through FUNC-6, AR-1 through AR-7) has now been **applied to the live project
and deployed**:

- Project `tlvtqddkoqljabjvythl` was found paused on 2026-12-12 and restored.
- All 7 repo-only migrations archived to `supabase/migrations_archive/repo_only_never_applied/`
  (none were ever applied; archiving only prevents `db push --include-all` from
  reaching them — see `docs/MIGRATION_RECONCILIATION.md`).
- All 8 pending migrations (`20261025100000`–`20261025100700`) applied to the
  live database via the Supabase management API, in order, and verified with
  `get_advisors(type: security)` afterward — only the previously-documented,
  intentional WARNs remain (internal helper functions needed by RLS policies).
- Both edge functions (`login-with-identifier`, `delete-account`) redeployed
  from the current repo source (handler + shared CORS helper).
- `src/integrations/supabase/types.ts` regenerated from the live schema.
- `npm run build`, `type-check`, `lint`, and `npm test` (103/103) all re-verified
  clean after every step above.
- Vercel's production environment variables were confirmed (via the Vercel
  API, not just a local file) to already point at `tlvtqddkoqljabjvythl` on
  **both** `kappakonnect` and `kappakonnectdemo` projects — the `.env.vercel`
  reference to `bqhnlsowskqqhcgkxakq` was stale/never actually used. SEC-4 is
  resolved; no Vercel env change was needed.
- `npm audit`: tar bumped 7.5.4 → 8.1.8 (override), resolving 1 critical + 3
  high/moderate advisories via `npm audit fix`. Remaining: `zod <4.6.6` (high,
  client-side form validation only — self-DoS risk, not server-exploitable;
  left as an accepted risk because the v4 migration is a breaking change
  across 11 files and 8 `@hookform/resolvers` usages that needs its own
  dedicated pass, not a blind `--force`).
- `run-vulnerability-scan` remains deployed as a disabled stub (returns 410);
  no tool available in this session can delete an Edge Function slot, so full
  removal is still owner-dependent (Supabase CLI or dashboard).
- Added `.github/workflows/ci.yml` (build, type-check, lint, test, audit on
  every push/PR to `main`).
- `ALLOWED_ORIGINS` secret and Supabase Auth's leaked-password-protection
  toggle are **not** settable via any tool available in this session — both
  remain owner-dependent (see the final handoff report for exact steps).

Everything below this point is the original 2026-10-25 tracker, preserved as
the detailed per-finding record of what was fixed and how.

## Corrections to the audit (verified read-only against the live project)

| Audit claim | Actual live state |
|---|---|
| SEC-1/SEC-2 "confirmed live" | Live `create_announcement` / `create_notification` were already patched by hand: they use `auth.uid()` and check roles. The risk was the **repo**: only the vulnerable untimestamped file defined them, so a fresh install or replay reintroduced both bugs. Live still allowed protocol-relative links (`//evil.test`). |
| SEC-3 scanner "active" | Deployed v15 is a stub that returns HTTP 410. It is still a deployed slot that should be deleted. |
| Private channels "fail closed" | Worse: every authenticated read of `channels` raises **42P17 infinite recursion**, so Chat is broken for everyone, and `channel_members` lets anyone self-enroll in a private channel. |
| SEC-7 documents bucket "informational" | Live bucket is private, but the storage SELECT policy never compares the document row with the object being read. Once any document is visible to a user, they can list and read **every** file in the bucket. |
| (not in audit) | `get_member_directory()` is never called. Since the PII fix, members only see themselves in the Members directory, header search, leadership cards, task assignees and chat authors. |
| (not in audit) | `violations` table does not exist live; the Admin Violations tab was broken. Tasks had no DELETE policy, so "Task deleted" was a false success. |
| (not in audit) | Live migration history contains 6 migrations missing from the repo; 7 repo files were never applied. `supabase db push` is unsafe until reconciled (see `MIGRATION_RECONCILIATION.md`). |
| (not in audit) | Settings showed "Two-Factor Authentication" and privacy switches that only wrote to localStorage. |

## Tracker

| ID | Status | Key files / artifacts | Tests | Remaining risk / approval |
|---|---|---|---|---|
| SEC-1 | Fixed locally | `20261025100000_secure_notification_rpcs.sql`, `SendAnnouncementDialog.tsx` | `supabase/tests/db/notifications.test.ts`; also confirmed the legacy definitions are exploitable in the harness | Apply migration (A1) |
| SEC-2 | Fixed locally | same migration; direct-insert `created_by` pinned | same | Apply migration (A1) |
| SEC-3 | Plan ready | none (no repo callers remain) | — | Delete remote function (A4); decide on `vulnerability_scan_*` tables (A10, both have 0 rows) |
| SEC-4 | Partly fixed | `docs/ENVIRONMENTS.md`, `.env.example`, `.gitignore`, `supabase/config.toml`, README | — | **Owner decision:** Vercel points at `bqhnlsowskqqhcgkxakq`, which is not in your Supabase org (A7) |
| SEC-5 | Fixed locally | `20261025100400_account_deletion_retention.sql`, `delete-account/{handler,index}.ts` | `retention_and_audit.test.ts`, `edge_functions.test.ts` | Apply migration **before** deploying the function (A1, A2). Channel posts by a departing member are still cascade-deleted (existing behavior, product decision). Uploaded files are not removed from storage. |
| AR-1 | Report + safe moves | `docs/MIGRATION_RECONCILIATION.md`; 4 live-only migrations restored verbatim; 2 placeholders; 6 read-only diagnostics moved to `supabase/scripts/diagnostics/` | — | History rewrite / archive / baseline need approval (A3) |
| AR-2 | Fixed | `package.json` `type-check`; regenerated `types.ts`; Tasks select bug fixed via member directory | `npm run type-check`: 0 errors (was 191 hidden) | Regenerate types after migrations (A9) |
| SEC-6 | Fixed locally | `20261025100600_login_identifier_hardening.sql`, `login-with-identifier/{handler,index}.ts`, `_shared/cors.ts`, `config.toml` `verify_jwt` | `login_identifier.test.ts`, `edge_functions.test.ts`; `deno check` passes | Apply migration, deploy function, set `ALLOWED_ORIGINS` (A1, A2, A5) |
| FUNC-1 / SEC-9 | Fixed locally | `20261025100100_channel_membership_access.sql`, `src/components/chat/*`, `CreateChannelDialog.tsx`, `Chat.tsx` | `channels.test.ts` (recursion, self-enrollment, posting, leave/remove, column grants) | Apply migration (A1). Chat stays broken in production until then. |
| FUNC-2 | Implemented | Events (create, filter, real RSVP, timezone fix), Tasks (edit, real delete), Chat (edit, leave, pin, members, attachments via `20261025100200_chat_attachments.sql`) | DB tests + `logic.test.ts` | Signed-in flows not exercised in a browser (no test credentials; depend on A1) |
| FUNC-3 | Fixed | `ProtectedRoute.tsx` (`requireAnyRole`), `App.tsx`, `AuthContext.tsx` (roles-loaded state) | `ProtectedRoute.test.tsx`; browser-checked signed-out redirect | — |
| FUNC-4 | Fixed | `Auth.tsx` (dedicated forgot view), `ResetPassword.tsx`, `AuthContext.tsx`, `lib/password-policy.ts` | `auth-recovery.test.tsx`; browser-checked validation, expired link, no-session state, mobile | Add `/reset-password` to Auth redirect allow-list (A6) |
| FUNC-5 | Fixed locally | `20261025100500_audit_log_integrity.sql`, `AdminPanel.tsx` | `retention_and_audit.test.ts` | Apply migration (A1) |
| FUNC-6 | Verified | `dist/`, `dev-dist/` are ignored and untracked; ESLint now ignores them | — | — |
| SEC-7 | Fixed locally | `20261025100300_document_file_access.sql`, `Documents.tsx` (delete now verifies and removes the file) | `documents.test.ts` | Apply migration (A1) |
| SEC-10 | Triaged | `brace-expansion` 1.1.21, `lovable-tagger` 1.3.5 (non-breaking), test deps added | full suite rerun | `zod` (high): fix only in v4 (major, plus `@hookform/resolvers` major). Used only for client-side form validation, so the exposure is self-DoS. Upgrade as a separate change. `uuid`/`xcode` via `@capacitor/cli` (build-time only). `postcss-selector-parser` via Tailwind 3 (needs Tailwind 4, build-time only). |
| Leaked-password protection | Documented | — | — | Enable in dashboard (A8) |
| AR-3 | Fixed | ESLint: 0 errors, 0 warnings (was 58); no `any`, no suppressions, no rule loosening | — | — |
| AR-4 | Partial | Extracted `TaskCard`, chat data/dialogs/picker, `PrivacySettingsCard`; Settings ~1,180 → ~690 lines | — | AdminPanel (~1,600 lines) still large; split tab-by-tab later |
| AR-5 | Partial | Removed unused `src/routes.tsx` (tracked in git) | — | Nested `KappaKonnect/` Xcode project with its own `.git` (A11); scanner tables (A10) |
| AR-6 | Added | Vitest + PGlite (real Postgres in-process, no Docker or credentials) + Testing Library | **103 tests, 9 files** | Add CI to run `npm test`, `type-check`, `lint`, `build` |
| AR-7 | Mitigated | `netlify.toml` now has the same security headers as `vercel.json` | — | Delete `netlify.toml` if Netlify is unused (A12) |

## Approval-gated operations (exact commands)

Run from the repo root. Confirm the ref first (`docs/ENVIRONMENTS.md`).

**A3 — reconcile migration history first** (required before A1 via the CLI). Recommended: archive the 7 repo-only timestamped files. Three of them would re-open fixed leaks.
```bash
mkdir -p supabase/migrations_archive && git mv supabase/migrations/20260113023130_8c674232-3cf4-4b5f-b86a-a25d8eb40dc3.sql supabase/migrations/20260126120000_document_folders_allow_authenticated_create.sql supabase/migrations/20260126120100_documents_allow_creator_and_eboard_delete.sql supabase/migrations/20260126120200_documents_ensure_view_policy.sql supabase/migrations/20260126130000_folders_docs_everyone_and_visibility.sql supabase/migrations/20260126140000_vulnerability_scan_type.sql supabase/migrations/20260126150000_profiles_career_fields.sql supabase/migrations_archive/
```

**A1 — apply the 8 pending migrations** (20261025100000 … 20261025100700), in order:
```bash
supabase link --project-ref tlvtqddkoqljabjvythl
```
```bash
supabase db push --dry-run
```
```bash
supabase db push
```
Then verify:
```bash
supabase migration list
```
and re-run the Supabase security advisors (expect the "RLS enabled, no policy" INFO on `login_attempt_audit` to remain; that is intentional).

**A2 — deploy edge functions** (after A1):
```bash
supabase functions deploy login-with-identifier --no-verify-jwt --project-ref tlvtqddkoqljabjvythl
```
```bash
supabase functions deploy delete-account --project-ref tlvtqddkoqljabjvythl
```

**A4 — delete the disabled scanner function:**
```bash
supabase functions delete run-vulnerability-scan --project-ref tlvtqddkoqljabjvythl
```

**A5 — CORS allowlist for edge functions** (fill in your production origin):
```bash
supabase secrets set ALLOWED_ORIGINS="https://<your-domain>,capacitor://localhost,https://localhost" --project-ref tlvtqddkoqljabjvythl
```

**A6 — Auth redirect URLs:** Dashboard → Authentication → URL Configuration → add `https://<your-domain>/reset-password` (and the Capacitor scheme if used). Verify by requesting a reset and landing on the page with a working form.

**A7 — Vercel environment:** decide which Supabase project production uses, then set `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` in Vercel → Settings → Environment Variables and redeploy.

**A8 — leaked-password protection:** Dashboard → Authentication → Providers → Email → enable "Prevent use of leaked passwords" (requires a paid plan). Verify: the `auth_leaked_password_protection` advisor disappears.

**A9 — regenerate types after A1:**
```bash
supabase gen types typescript --project-id tlvtqddkoqljabjvythl > src/integrations/supabase/types.ts
```

**A10 — optional:** drop `vulnerability_scan_results` and `vulnerability_scan_audit` (both have 0 rows) with a new timestamped migration.

**A11 — decide:** the untracked nested Xcode project `KappaKonnect/` (has its own `.git`) duplicates `ios/App`. Keep, move out of the repo, or delete.

**A12 — decide:** delete `netlify.toml` and `public/_redirects` if Netlify is not used.

**Feature approval — real two-factor auth:** implement Supabase TOTP MFA (enrol with QR via existing `qrcode.react`, challenge at sign-in) **and** enforce `aal2` in RLS for users with a factor. UI-only MFA would be bypassable through the API. The fake toggle has been replaced with an honest "not available yet" notice.

## Deployment order

1. A3 → A1 (database) → A9 (types)
2. A2 (functions) → A5
3. Deploy the frontend (it relies on `channels.is_pinned`, `messages.attachment_*`, `audit_log.source`, `violations`).

Deploying the frontend before A1 fails safe (errors, not data exposure). Chat stays broken in production until A1 lands.

## Not verified

- Signed-in UI flows in a browser (no test account; they also need A1).
- Behaviour on the live database. Everything was tested against a PGlite copy of the live schema built from catalog queries, not against the real project.
- iOS/Android Capacitor builds.

## Follow-ups

- Settings → Notifications preferences are stored in localStorage while a `notification_preferences` table exists. Wire them to the table.
- Build warnings: `"use client"` directives in 4 shadcn UI files are ignored by Vite (harmless).
- Add CI (GitHub Actions) for test, type-check, lint and build.
