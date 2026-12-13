# KappaKonnect Production-Readiness Audit

**Scope:** Full static code audit (`/Users/Tavis/KappaKonnect-main`) + live read-only verification against the linked Supabase project (`tlvtqddkoqljabjvythl`, "KappaKonnect Demo") via Supabase MCP (`get_advisors`, `list_tables`, `list_edge_functions`, read-only `execute_sql`). No files were modified, no migrations applied, no production data changed. A second Supabase project (`pdgcvitdmchstvwmwznl`, "Secure Access") exists but is **INACTIVE**; `.env.vercel` references a third ref (`bqhnlsowskqqhcgkxakq`) that does not appear in the account's project list at all — likely stale/wrong.

**Method:** Static review of `src/`, `supabase/migrations/` (~95 files), `supabase/functions/`, config files, and dependency manifests, performed in three parallel passes (security; architecture/code-quality/build checks; functional/UX + DB/RLS), then cross-checked against the live database where static findings conflicted with each other. Live checks resolved several cases where the migration *files* disagreed with what's actually deployed.

---

## A. Executive Summary

KappaKonnect is a functional, feature-rich chapter-management app (events, tasks, messaging, documents, alumni directory, payments tracking, admin tools) built on React/Vite + Supabase + Capacitor. The core RLS model is mostly sound and the live database is in several respects **safer than the migration files suggest** (see corrections in section D) — but there are real, live, exploitable issues:

- **Two SECURITY DEFINER RPCs (`create_announcement`, `create_notification`) are callable by any authenticated user on the live database right now**, and let any member impersonate an admin/e-board announcement or send spoofed notifications (including phishing links) to any user. This is the most serious confirmed issue.
- **The `run-vulnerability-scan` edge function is still deployed and ACTIVE** in the live project even though its source was deleted from the repo working tree — the deletion was never shipped.
- **Three different Supabase project refs appear across env/config files**, which is a real operational hazard (wrong environment could be targeted by a build).
- The `documents` storage bucket is **correctly private** on the live project (`public: false`), contradicting an older migration file that would have made it public if it were ever (re-)applied as written — this is a dangerous migration file to leave in the repo, but it is **not currently exploitable**.
- `chapter_settings` and `audit_log` RLS **live** are properly scoped (admin/e_board-gated, self-only insert) — an earlier-looking migration file suggested otherwise, but the live policies are correct. The repo's migration history is unreliable as a source of truth; this is itself a finding (see AR-1).
- Private chat channels are broken for everyone except the creator (fails closed, so not a security hole, but a real functional bug).
- No test suite exists; the `type-check` npm script is a no-op (always exits 0) while the real TypeScript compile has 191 errors, some of which are genuine bugs (e.g. Tasks.tsx reading columns it never selected).

**Is it safe to release today?** No — not until SEC-1/SEC-2 (the RPC privilege issues) are fixed and the orphaned `run-vulnerability-scan` function is removed from the live project. Everything else can realistically follow in the first post-launch sprint, provided SEC-1/SEC-2 land first since they're live, zero-click, no-special-access exploits.

---

## B. Skills Utilized

- **`security-review`** (installed Claude Code skill): invoked and its checklist followed for the authentication/authorization/RLS/secrets/injection review in section D.
- **General-purpose research agents** acting as application-security, QA/UX, and code-quality reviewers (no dedicated "database-administrator" or "UI/UX" skill was installed in this environment, so those perspectives were applied directly rather than through a packaged skill).
- **Supabase MCP tools** (`get_advisors`, `list_tables`, `list_edge_functions`, `execute_sql` read-only) — used to verify static findings against the actual live database rather than trusting migration files alone. This caught at least three cases (below) where the repo and the live DB disagree.
- **Limitation:** `.agents/skills` only contains App Store Optimization (ASO) skills, not relevant here. No automated SAST/dependency-scanning skill beyond `npm audit` was available or used.

---

## C. Application Architecture

- **Frontend:** Vite 7 + React + TypeScript, shadcn/Radix UI, TanStack Query, next-themes, PWA via `src/sw.ts` (injectManifest). Routing is declared inline in `src/App.tsx`; a separate `src/routes.tsx` exists but is **dead code** (imported nowhere) and is stale (missing `/reset-password`, `/payments`).
- **Mobile:** Capacitor 8 wraps the web build for `android/` (Gradle) and `ios/App`. A second, untracked, stray Xcode project (`KappaKonnect/KappaKonnect.xcodeproj`, with its own `.git`) sits in the repo root and duplicates/conflicts with `ios/App`.
- **Backend:** Supabase (Postgres 17, GoTrue auth, Storage, Edge Functions on Deno). 23+ RLS-enabled tables. Three edge functions: `delete-account`, `login-with-identifier` (both new/untracked, both `@ts-nocheck`), and `run-vulnerability-scan` (deleted from the repo but **still deployed live**).
- **Auth:** Supabase Auth (email/password) plus a custom `login-with-identifier` function that resolves a username/phone to an email and then still authenticates through GoTrue's password grant — i.e., it is a lookup layer, not a bypass. Password reset (`ResetPassword.tsx`) is newly implemented and wired into the Supabase `PASSWORD_RECOVERY` flow, but the file is **untracked** (not committed).
- **Deployment:** Both `vercel.json` and `netlify.toml` exist (pick one; having both is a latent conflict risk). `vercel.json` sets a strict CSP/HSTS/X-Frame-Options; `netlify.toml` sets none of those.
- **Migrations:** ~95 SQL files, only ~9 with proper CLI timestamps. The rest (`fix_*`, `diagnose_*`, `troubleshoot_avatars.sql`, `run_in_sql_editor.sql`, etc.) are untimestamped, hand-run-in-the-SQL-editor-style scripts that the Supabase CLI would skip on a fresh `db push`. **The repo cannot currently reproduce the live schema.** This is why several static findings below turned out to be wrong when checked against the live DB — the file that "defines" a policy may never have been the one actually applied.

---

## D. Security Findings

Severity/confidence corrected against live DB checks where noted. IDs: SEC-1.. for security, FUNC-1.. for functional, AR-1.. for architecture/quality.

### SEC-1 — HIGH — `create_announcement` lets any authenticated user impersonate an admin/e-board broadcaster
- **Confidence:** **Confirmed live.** Supabase's own security advisor on the live project flags this function as executable by `authenticated` via `/rest/v1/rpc/create_announcement`, and `execute_sql` confirms EXECUTE is granted to `{authenticated, service_role, postgres}`.
- **Where:** `supabase/migrations/create_notifications_system.sql:91-120`; called from `src/components/dialogs/SendAnnouncementDialog.tsx:50`.
- **Why:** The function is `SECURITY DEFINER`. Its authorization check is `has_role(_created_by, 'admin'/'e_board')`, but `_created_by` is a caller-supplied parameter (defaulting to, but overridable from, `auth.uid()`). Any member can discover an admin's UUID (the `user_roles` table is readable by any authenticated user) and pass it as `_created_by`.
- **Exploit:** `supabase.rpc('create_announcement', {_title, _message, _link: 'https://phish.example', _created_by: '<admin-uuid>'})` — every member receives a notification that appears to come from a real admin, containing an attacker-controlled link.
- **Remediation:** Drop the `_created_by` parameter entirely; use `auth.uid()` inside the function body. Then `REVOKE EXECUTE ON FUNCTION create_announcement FROM authenticated; GRANT EXECUTE ... TO <specific role or keep admin check but ignore the param>`.
- **Verify fix:** Re-run `get_advisors(type: security)` — the WARN should disappear — and confirm a non-admin RPC call now fails/raises instead of succeeding.

### SEC-2 — HIGH — `create_notification` has no authorization check at all
- **Confidence:** **Confirmed live** (same advisor output; EXECUTE granted to `authenticated`).
- **Where:** `supabase/migrations/create_notifications_system.sql:~122-145`.
- **Why:** `SECURITY DEFINER`, inserts a notification row for any `_user_id` with attacker-chosen `_title`, `_message`, `_type`, `_link`, and spoofed `_created_by`. No role/ownership check exists.
- **Exploit:** Any logged-in member can send an arbitrary, spoofed-sender notification (including a phishing link) to any single user or, by looping, to every user.
- **Remediation:** Add an authorization check (role-gate it like `create_announcement` should be, or restrict to triggers/service role only) and force `created_by = auth.uid()`.
- **Verify fix:** Same advisor re-check as SEC-1; attempt the RPC as a non-privileged test user and confirm it's rejected.

### SEC-3 — MEDIUM — Orphaned `run-vulnerability-scan` edge function is still deployed live
- **Confidence:** Confirmed live via `list_edge_functions` — status `ACTIVE`, `verify_jwt: true`.
- **Why it matters:** The function's source and the Python scanner scripts behind it were deleted from the working tree, but **deletion was never pushed to the project** — `supabase functions delete` was never run. It requires a valid JWT (not fully open), but it's unmaintained, untracked attack surface that nothing in the current app calls, and its backing table (`vulnerability_scan_results`) still exists and accumulates rows no one reviews.
- **Remediation:** `supabase functions delete run-vulnerability-scan` against project `tlvtqddkoqljabjvythl`, and decide whether to drop `vulnerability_scan_results`/`vulnerability_scan_audit` or keep them for historical record.
- **Verify fix:** `list_edge_functions` no longer lists it.

### SEC-4 — MEDIUM — Inconsistent Supabase project refs across environment/config files
- **Confidence:** Confirmed in files; `tlvtqddkoqljabjvythl` (.env/.env.demo) is confirmed as the real, active project. `supabase/config.toml` points at `fnadreqdoypkoczysqzt` (not in the account's project list — likely a stale/wrong linked ref), and `.env.vercel` points at `bqhnlsowskqqhcgkxakq` (also not found via `list_projects`).
- **Risk:** A production deploy or `supabase db push` run against the wrong/stale ref could silently fail or target nothing; a developer could be misled about which policies are "live."
- **Remediation:** Re-run `supabase link --project-ref tlvtqddkoqljabjvythl`, fix `.env.vercel`, and document the single source of truth for the project ref in the README.

### SEC-5 — MEDIUM — `delete-account` deletes the *other* party's copy of DMs and the user's own audit trail
- **Confidence:** Confirmed in code (`supabase/functions/delete-account/index.ts:58-62`).
- **Why:** Correctly scoped to the JWT-derived caller (no IDOR), but hard-deletes every `direct_messages` row where the caller is sender *or* recipient (wiping the other person's inbox copy too) and deletes the caller's own `audit_log` rows.
- **Impact:** A member who is the subject of a violation report or harassment complaint can delete their account and erase both the counterpart's DM history and the admin audit trail about them.
- **Remediation:** Make `audit_log.user_id` and DM foreign keys use `ON DELETE SET NULL` (or anonymize instead of deleting), and delete only the *caller's own* visibility into DMs, not the counterpart's.

### SEC-6 — LOW — `login-with-identifier`: wildcard injection + user enumeration via timing
- **Confidence:** Confirmed in code (`supabase/functions/login-with-identifier/index.ts:~78-97`).
- **Why:** Uses `.ilike("full_name", input)` without escaping `%`/`_`, so attacker input can act as a SQL wildcard to probe for matching accounts. Unknown identifiers also return measurably faster than known ones, leaking existence via timing. Function is deployed `verify_jwt: false` (intentionally public, since it's pre-login) with `Access-Control-Allow-Origin: *`, so it's reachable from any origin for probing.
- **Remediation:** Escape `%`, `_`, `\` or match on exact normalized username; equalize response timing; consider rate-limiting by IP as well as by identifier (the existing `login_attempt_audit` table — confirmed to exist live — only has RLS enabled with **no policies**, which the Supabase advisor also flags; confirm the edge function uses the service role so inserts still succeed despite no policies, and add policies or an explicit comment stating that's intentional).

### SEC-7 — INFORMATIONAL — `documents` bucket: migration file is dangerous, but live config is correct
- **Live:** `storage.buckets` shows `documents` with `public: false`. Good — this is correct for signed-URL access as implemented in `Documents.tsx`/`CreateDocumentDialog.tsx`.
- **Risk:** `supabase/migrations/create_documents_storage.sql` defines the bucket with `public = true` plus an unrestricted "Public can view documents" SELECT policy. It's untimestamped, so it evidently was never (re-)applied as written — but if anyone ever runs it (e.g., during a disaster-recovery restore from migrations), every document becomes world-readable.
- **Remediation:** Fix or delete that migration file so it matches reality (`public = false`, SELECT policy scoped to the `documents` table's own visibility rules), and give it a proper timestamp so `db push` actually tracks it going forward.

### SEC-8 — INFORMATIONAL — `chapter_settings` / `audit_log`: live policies are correct; migration files are misleading
- **Live (verified via `pg_policies`):** `chapter_settings` — SELECT requires `auth.uid() IS NOT NULL`, ALL (manage) requires admin/e_board. `audit_log` — SELECT requires admin/e_board, INSERT requires `user_id = auth.uid()` (not `WITH CHECK (true)` as an older migration file would suggest).
- **Residual nicety, not a vulnerability:** Any member can still insert *their own* arbitrary audit_log row (self-serving false entries), since the INSERT check only pins `user_id`, not which `action`/content is logged. Low severity — consider restricting inserts to triggers/service role only if audit integrity matters beyond attribution.
- **Why flagged at all:** This is a case where trusting the migration *files* alone would have produced a false "HIGH" finding. Documented here so the dev team knows the file history is not reliable (see AR-1) and doesn't "fix" something already fixed.

### SEC-9 — INFORMATIONAL — Messaging: private channel RLS ignores membership (fails closed)
- **Confidence:** Confirmed in code (`create_chat_tables.sql:45-115`); not independently re-verified live in this pass.
- **Why:** Channel SELECT/INSERT policies check only `channels.created_by = auth.uid()` — `channel_members` is never consulted, so anyone other than the creator is locked out of a channel they were added to. `channel_members` INSERT allows self-insertion with no channel-level check, but since reads ignore membership anyway, this grants nothing today. This is a **functional bug (see FUNC-1)**, not a security hole, but fix it carefully — the naive fix ("check channel_members too") would need to also lock down the self-insert hole, or it becomes exploitable.

### SEC-10 — INFORMATIONAL — Dependencies
- `npm audit`: 10 known advisories (8 moderate, 2 high). Highest: `zod < 4.6.6` memory-exhaustion (GHSA-mrhx-c7xc-m3w5), used client-side. Others are build-tooling-only (uuid via `xcode`→`@capacitor/cli`). None are server-exploitable as used here, but `zod` should still be bumped before relying on it for any server-trust-boundary validation in the future.
- Leaked-password protection (HaveIBeenPwned check) is **disabled** on the live Supabase Auth config — flagged by the advisor. Recommend enabling it.
- No secrets found committed to git beyond the intentionally-public anon key/URL in `.env`/`.env.demo`.

---

## E. Functional and UX Findings

- **FUNC-1 (Medium):** Private chat channels are unusable for every member except the creator (see SEC-9) — a real, user-facing broken feature, not just an edge case.
- **FUNC-2 (Medium):** Several primary actions are stubs that just show a toast: Chat "Edit channel"/"Leave channel" (`Chat.tsx:656,660`), Chat file upload (`Chat.tsx:234`, TODO), Events "Filter"/"Create event" (`Events.tsx:93,97` — event creation, a core feature, does nothing), Tasks "Edit task" (`Tasks.tsx:404`).
- **FUNC-3 (Low-Medium):** `AdminPanel` route uses a generic `ProtectedRoute` and gates visibility purely client-side (`hasRole("admin") || hasRole("e_board")`, `AdminPanel.tsx:104`) — any authenticated user can navigate to `/admin` and will briefly see the gated shell while roles load. Not a data-exposure issue since the actual data fetches are still RLS-protected, but it's a UX leak of the admin surface and worth a server-side-aware route guard.
- **FUNC-4 (Low):** `Auth.tsx`'s "Forgot password?" reuses the login email field rather than a dedicated input (`Auth.tsx:207`) — confusing but functional.
- **FUNC-5 (Low):** `logAudit` in `AdminPanel.tsx:521` doesn't check the insert's error, so audit-log writes can fail silently.
- **FUNC-6 (Low):** `dist/` and `dev-dist/` build output appear to be committed to the repo root; confirm `.gitignore` actually excludes them going forward (it's currently modified in the working tree).
- Accessibility/responsiveness/visual QA could not be performed against a live rendering in this pass (no safe local dev-server run against a non-demo project was attempted to avoid touching the real Supabase project's auth state); this should be done as a follow-up with a disposable test account.

---

## F. Architecture and Code Quality

- **AR-1 (High — process risk, not a bug):** The migration history is not CLI-reproducible — ~86 of ~95 files lack proper timestamps and are mixed in with one-off diagnostic/data scripts (`diagnose_*`, `troubleshoot_avatars.sql`, `run_in_sql_editor.sql`). Several objects (`has_role`, `check_task_assignment_permission`, document/folder policies) are redefined 2-4 times across files with no clear "last one wins" ordering. **This is why static analysis of the repo alone produced both false positives (SEC-7, SEC-8) and could have produced false negatives.** Fix: squash into a clean, timestamped migration baseline and move diagnostic/one-off scripts into a non-migrations folder.
- **AR-2 (High):** `npm run type-check` is a no-op — the root `tsconfig.json` has `"files": []`, so `tsc --noEmit` against it always exits 0 regardless of real errors. Running the real check (`npx tsc --noEmit -p tsconfig.app.json`) surfaces **191 errors**, including a genuine logic bug: `Tasks.tsx:188-190` reads `crossing_year`, `chapter`, `line_order` from a Supabase query whose `select` only returns `{user_id, full_name}` — those fields are always `undefined` at runtime.
- **AR-3 (Medium):** Lint fails: 58 problems (44 errors/14 warnings) across 24 files, mostly `no-explicit-any` (~36 occurrences) and `react-hooks/exhaustive-deps` (e.g., `Chat.tsx:119/128/183` causing possible re-render loops; `Members.tsx:189` missing a dependency).
- **AR-4 (Medium):** Oversized components: `AdminPanel.tsx` (1569 lines, 26 separate `.from()` calls), `Settings.tsx` (1177 lines). Several others (`Chat`, `Members`, `AlumniProfile`, `Notifications`, `Documents`, `Tasks`) are 450-700+ lines. These should be decomposed for maintainability, not urgency.
- **AR-5 (Low):** Dead code — `src/routes.tsx` (unused), orphaned `vulnerability_scan_results`/`vulnerability_scan_audit` tables and their migration after the scanner feature's removal, a duplicate/stray `KappaKonnect/KappaKonnect.xcodeproj` nested project with its own git repo.
- **AR-6 (Low):** No automated test suite exists at all (no test script, no framework installed).
- **AR-7 (Low):** Both `vercel.json` and `netlify.toml` are present — decide on one deployment target to avoid config drift (the two currently have different security-header postures).

---

## G. Test and Verification Results

| Check | Command | Result | Notes |
|---|---|---|---|
| Production build | `npm run build` | **PASS** | Vite build + PWA service worker succeed; precache ~8.6MB/45 entries (large, worth trimming later). |
| Type check (project script) | `npm run type-check` | **"Passes" but checks nothing** | Root `tsconfig.json` has `files: []`; false sense of safety. |
| Type check (real) | `npx tsc --noEmit -p tsconfig.app.json` | **FAIL** | 191 errors, incl. the Tasks.tsx bug above. |
| Lint | `npm run lint` | **FAIL** | 58 problems (44 errors, 14 warnings), 24 files. |
| Unit/integration tests | n/a | **Not performed — none exist** | No test script or framework in `package.json`. |
| `npm audit` (prod deps) | `npm audit --omit=dev` | 7 vulns (6 moderate, 1 high) | zod high; rest moderate/build-tooling. |
| `npm audit` (full) | `npm audit` | 10 vulns (8 moderate, 2 high) | |
| DB security advisors | `get_advisors(type: security)` live | 1 INFO, 2 WARN categories (5 findings), 1 WARN | See SEC-1/2/6 and leaked-password-protection. |
| Live storage/RLS spot-check | read-only `execute_sql` | Done | Confirmed `documents` bucket private, `chapter_settings`/`audit_log` policies correct (contradicts stale migration file reading). |
| Migration consistency | manual review | **Blocked/Inconclusive by design** | Repo migration history isn't CLI-reproducible (AR-1); live DB had to be queried directly to get ground truth. |
| E2E / browser walkthrough | — | **Not performed** | Avoided running a live dev session against the real demo Supabase project's auth without a disposable test account; recommend as a dedicated follow-up. |

---

## H. Prioritized Remediation Roadmap

**Phase 0 — before release (live, zero-click exploitable):**
- SEC-1: Fix `create_announcement` caller-supplied `_created_by`. *Complexity: Small. Acceptance: non-admin RPC call rejected; advisor WARN clears.*
- SEC-2: Add authorization to `create_notification`. *Small. Same acceptance pattern.*
- SEC-3: Delete the orphaned live `run-vulnerability-scan` function. *Trivial. Acceptance: gone from `list_edge_functions`.*

**Phase 1 — high-risk / data-integrity, pre- or immediately post-launch:**
- SEC-4: Reconcile the three Supabase project refs; re-link CLI to the real project. *Small.*
- SEC-5: Fix `delete-account` to not destroy counterpart DMs/audit history. *Medium.*
- AR-1: Squash/clean the migration history into a reproducible timestamped baseline. *Large, but no dependency blocking Phase 0.*
- AR-2: Fix `type-check` script and the `Tasks.tsx` select bug. *Small.*

**Phase 2 — broken features / reliability:**
- FUNC-1/SEC-9: Fix private-channel RLS to honor `channel_members` *and* lock the self-insert hole in the same change (don't ship one without the other). *Medium.*
- FUNC-2: Implement or clearly hide the stubbed actions (event creation is the most important — it's a core feature currently non-functional). *Medium-Large depending on scope.*
- SEC-6: Harden `login-with-identifier` against wildcard/enumeration. *Small.*
- SEC-7: Fix the stale `create_documents_storage.sql` file to match live (private) config, with a real timestamp. *Small.*

**Phase 3 — performance/accessibility/UI polish:**
- AR-4: Decompose `AdminPanel.tsx`/`Settings.tsx`. 
- AR-3: Clear lint errors (`any` usage, hook deps) — the hook-dep issues in `Chat.tsx` are worth prioritizing since they can cause visible re-render churn.
- FUNC-3/FUNC-4/FUNC-5: Admin route guard, forgot-password UX, audit-insert error handling.
- Trim PWA precache size; pick one deploy target (Vercel or Netlify) and retire the other's config.

**Phase 4 — long-term maintainability:**
- AR-6: Stand up a test framework and cover at least the RLS-sensitive RPCs and auth flows.
- AR-5: Remove dead code (`routes.tsx`, orphaned scanner tables, the nested stray Xcode project).
- Enable Supabase leaked-password protection; consider periodic `get_advisors` checks in CI.

---

## I. Production-Readiness Checklist

- [ ] SEC-1/SEC-2 RPC privilege fixes deployed and advisor-clean
- [ ] `run-vulnerability-scan` removed from the live project
- [ ] Single, correct Supabase project ref used everywhere (CLI, env, Vercel)
- [ ] `delete-account` no longer destroys other users' data or own audit trail
- [ ] Migration history is timestamped and `db push`-reproducible
- [ ] Real `tsc` check wired into CI (not the current no-op script); zero errors
- [ ] Lint passes with zero errors
- [ ] Private messaging channels actually work for non-creator members
- [ ] Event creation (and other stubbed admin/member actions) implemented or removed from the UI
- [ ] Leaked-password protection enabled in Supabase Auth
- [ ] At least smoke-level automated tests exist for auth, RLS-sensitive RPCs, and document access
- [ ] One deployment target chosen (Vercel or Netlify) with security headers confirmed on it
- [ ] Manual QA pass of core flows (login, password reset, documents, admin panel, messaging) performed against a disposable test account
- [ ] Dependency advisories triaged (`zod` bump at minimum)

## J. Final Assessment

1. **What could prevent safe release today:** SEC-1 and SEC-2 are the real blockers — they are live, require no special access beyond a normal member login, and let any user impersonate admin communications or spam arbitrary users with spoofed notifications/phishing links. The orphaned `run-vulnerability-scan` function being live is also something to close before shipping, simply because nothing should be deployed that the team no longer intends to maintain.
2. **Five most important fixes:** (1) SEC-1 `create_announcement`, (2) SEC-2 `create_notification`, (3) SEC-3 remove orphaned scanner function, (4) SEC-4 fix project-ref inconsistency, (5) AR-2 make the type-check script actually check types (it's currently hiding 191 real errors, including a shipped bug).
3. **What can wait until after launch:** Component decomposition (AR-4), lint cleanup (AR-3), PWA bundle trimming, choosing one deploy target over the other, and most of the Phase 3/4 items — none of these are exploitable or user-blocking on day one.
4. **Evidence still needed before declaring it production-ready:** A real manual/E2E walkthrough of core flows on a disposable test account (not performed in this pass to avoid touching the live demo project's real auth state); confirmation that the private-channel fix (FUNC-1/SEC-9) doesn't reopen the self-insert hole; and a clean `get_advisors` run after the SEC-1/2/3 fixes land.
