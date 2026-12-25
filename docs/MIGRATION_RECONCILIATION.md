# Supabase Migration Reconciliation (finding AR-1)

**Correction, 2026-12-25:** where this page says `npm test` replays the migrations against an empty database, read "against a saved copy of the October 2026 live structure" (`supabase/tests/fixtures/live_baseline.sql`). A rebuild from empty has never been shown to work. Everything since `20261225084052` was applied live in order, and each file is named after the version the live database recorded.

**Date:** 2026-10-25
**Live project:** `tlvtqddkoqljabjvythl` ("KappaKonnect Demo")
**How this was checked:** read-only catalog queries (`pg_policies`, `pg_get_functiondef`, `pg_trigger`, `information_schema.columns`, `pg_constraint`, `pg_indexes`, `storage.buckets`, `pg_publication_tables`, `supabase_migrations.schema_migrations`) through the Supabase MCP `execute_sql` tool. No DDL or DML was run, no Supabase CLI command contacted the remote project, and no user rows were read. Data migrations were therefore **not** checked row by row.

**Local changes made for this finding:** 6 read-only diagnostic scripts moved to `supabase/scripts/diagnostics/` (§6), and one path reference updated in `docs/UPLOAD_AVATAR_PHOTOS.md`. No SQL file was edited, and no timestamped file was moved or renamed.

---

## 2026-12-13 update — the 8 pending migrations were applied, and a new drift was found and fixed

The 8 migrations listed as "pending" below (§2, version `20261025100000`) were applied to the live project on 2026-12-13, in order, via the Supabase management API (no CLI). `supabase_migrations.schema_migrations` was then corrected so each one's recorded version matches its filename exactly (the apply tool initially recorded them under the application timestamp, not the filename's — a new drift that was caught and fixed immediately via `UPDATE supabase_migrations.schema_migrations SET version = ...`, not a schema change).

A second, more interesting drift was found the same day: an emergency hotfix applied directly against live back on 2026-10-25 (`is_channel_member`, a two-argument overload, fixing the `42P17` recursion that was breaking Chat) had never been captured as a migration file. Writing it as one (`20261025173751_fix_channels_rls_infinite_recursion.sql`) and cleaning up its now-dead function in a follow-up (`20261213035228_...`) **broke the PGlite test harness's full-replay rebuild** (47 of 104 tests failed) — because both files' real applied timestamps sorted *after* `20261025100100_channel_membership_access.sql`, which had already fully superseded them, so replaying in filename order corrupted the end state. Both files were moved to `supabase/migrations_archive/superseded_interim_hotfixes/` (see that folder's README) rather than kept active. A subsequent full `npm test` run replayed all 17 CLI-visible migrations against a fresh, empty Postgres instance and passed 104/104 — a genuine, free, repeatable schema-rebuild verification (see `docs/BACKUP_AND_RECOVERY.md`).

**Lesson for next time:** when writing a migration file to capture an emergency hotfix applied directly to live, check whether a *later* migration already supersedes it before adding the file — if so, don't add it at all, or add it with a timestamp that sorts *before* the migration that superseded it, never after.

---

## 1. Executive summary

1. **The migration chain cannot rebuild the database.** The Supabase CLI only reads files named `<digits>_<name>.sql`. Today that is 16 files (`000_complete_setup.sql` counts, with version `000`). The other ~78 `.sql` files in `supabase/migrations/` are silently skipped. Even the 8 versions that *are* in live history can't build a fresh database on their own: `20261007162911` references `channel_members`, `audit_log`, `get_member_directory()`, `get_active_member_count()`, `create_announcement()`, `create_notification()` and `create_demo_profile()`. Only skipped untimestamped files create those, or nothing in the repo does.
2. **The live database has a lot of schema that no repo file creates** (§5). Examples are the tables `login_attempt_audit` and `vulnerability_scan_audit`; the functions `resolve_login_email`, `get_member_directory`, `get_active_member_count` and `sync_message_sender_user_ids` (plus its trigger); the hardened bodies of `create_announcement` and `create_notification`; about 10 policies; and about 20 indexes. The live database is the only complete source of truth, so the baseline has to be **dumped from live**, not rebuilt from files.
3. **7 timestamped files exist only in the repo** (§4). Four have effects that are already fully present live and are safe to mark as applied. Three (`20260113023130`, `20260126120200`, `20260126130000`) would **weaken live security** if they ran: they re-create the private-channel and message read leak, expose every document row to every member, and let any member create public documents.
4. **`supabase db push` is unsafe today** (§7). Without `--include-all` it refuses to run, which also blocks the new `20261025*` fixes. With `--include-all` it tries `20260113023130` first, which re-creates the leaky `channels`/`messages` SELECT policies before failing on a duplicate policy.
5. **Several untimestamped files are dangerous to re-run by hand** (§3.3), for example `rename_officer_to_e_board_and_document_visibility.sql` (`DROP TYPE app_role CASCADE`), `fix_profiles_view_policy.sql`, `create_documents_storage.sql` and `create_notifications_system.sql`.

---

## 2. Live vs repo migration history

| Version | Live `schema_migrations` | Repo file in `supabase/migrations/` | Notes |
|---|---|---|---|
| `000` | yes (`complete_setup`, 100 stmts) | `000_complete_setup.sql` | CLI treats `000` as a valid version. |
| `20260113013210` | yes (`remix_migration_from_pg_dump`, 105 stmts) | yes | Lovable "remix" pg_dump. |
| `20260113023130` | **no** | `20260113023130_8c674232-…sql` | Repo-only; see §4. |
| `20260126120000` | **no** | yes | Repo-only; see §4. |
| `20260126120100` | **no** | yes | Repo-only; see §4. |
| `20260126120200` | **no** | yes | Repo-only; see §4. |
| `20260126130000` | **no** | yes | Repo-only; see §4. |
| `20260126140000` | **no** | yes | Repo-only; see §4. |
| `20260126150000` | **no** | yes | Repo-only; see §4. |
| `20260716140000` | yes (no name, 0 stmts) | placeholder (empty) | Content not recoverable. Probably a `migration repair` or an out-of-band change. |
| `20260716150000` | yes (no name, 0 stmts) | placeholder (empty) | Same as above. |
| `20261007162911` | yes | yes (verbatim from live) | Verified: the policies it creates exist live, and the ones it drops are absent. |
| `20261007163006` | yes | yes | Verified via function ACLs (`check_task_assignment_permission`, `handle_new_user`, `resolve_login_email` are postgres/service_role only). |
| `20261007163047` | yes | yes | Verified: `has_role` is executable by anon/authenticated and not PUBLIC. |
| `20261007163127` | yes | yes | Verified: the `documents` bucket is private, 25 MB, 8 MIME types. |
| `20261025100000` | no (new, pending) | `20261025100000_secure_notification_rpcs.sql` | Being written by the orchestrating session. Not reviewed here. |

**Other observations**
- `supabase/config.toml` has `project_id = "fnadreqdoypkoczysqzt"`, which is **not** the live ref. The CLI uses this value only as a local stack name, but it is a leftover from the Lovable project and confuses readers.
- `supabase/.temp/` has no `project-ref`, so the CLI is not linked to any project right now.

---

## 3. Inventory of `supabase/migrations/`

Categories: **S** = schema migration, **P** = policy or permission change, **D** = data migration (row inserts/updates for alumni, avatars, profiles), **X** = read-only diagnostic, **M** = one-off manual operation (seed, cleanup, or a "run this in the SQL editor" fix), **U** = duplicate or superseded.

"Live?" means: **Yes** = effect present as written; **Partial** = some objects present or present in a modified form; **No** = not present; **Superseded** = replaced by a different live definition; **n/v** = data change not verified (that would need row reads).

### 3.1 Timestamped (CLI-visible)

| File | Cat. | Live? | Notes |
|---|---|---|---|
| `000_complete_setup.sql` | S+P | Partial (recorded as `000`) | Tables, `has_role`, `handle_new_user` and `update_updated_at_column` match live. These policies are **not** live: "Public profiles are viewable by authenticated users", "All users can create tasks", "Users can update own tasks", "Authenticated users can view channels", "Authenticated users can view messages", "Authenticated users can create documents", "Authenticated users can view documents", "Admins and alumni can create alumni records". |
| `20260113013210_remix_migration_from_pg_dump.sql` | S+P | Partial (recorded) | `has_role` and `handle_new_user` match live **exactly**. "Users can view profiles" and "E-Board and admins can create tasks" are not live. |
| `20260113023130_8c674232-…sql` | S+P | Partial / conflicting | See §4. Near-duplicate of `run_in_sql_editor.sql`. |
| `20260126120000_…` to `20260126150000_…` (6 files) | P / S | see §4 | Repo-only. |
| `20260716140000_…`, `20260716150000_…` | placeholder | n/a | Leave as-is. |
| `20261007162911_…`, `20261007163006_…`, `20261007163047_…`, `20261007163127_…` | P / S | Yes | Leave as-is. |
| `20261025100000_secure_notification_rpcs.sql` | P | pending | Orchestrator's file. Not reviewed here. |

### 3.2 Untimestamped (ignored by the CLI)

| File | Cat. | Live? | Notes |
|---|---|---|---|
| `add_alumni_career_info.sql` | D (+S) | cols Yes; data n/v | Adds 8 `alumni` columns idempotently, then about 55 UPDATEs. |
| `add_alumni_is_featured.sql` | S+P | Partial | `alumni.is_featured` is present. Live policy "Admins and e_board can update alumni" is `TO authenticated` with a WITH CHECK; this file has neither, so it is superseded. Live index `alumni_is_featured_idx` has no repo source. |
| `add_alumni_phone_bio.sql` | S | Yes | `alumni.phone`, `alumni.bio`. |
| `add_alumni_phone_public.sql` | S | Yes | `alumni.phone_public`. (`profiles.phone_public` also exists live, and **no** file creates it.) |
| `add_avatar_urls_to_profiles.sql` | D | n/v | |
| `add_avatars_2025_2024.sql` | D | n/v | Creates temporary helpers `gravatar_url` and `ui_avatar_url`, then drops them. Not live, as expected. |
| `add_avatars_spring_2017_through_fall_2023.sql` | D | n/v | Temporary helper, dropped at the end. |
| `add_chapter_advisor_avatar_urls.sql` | D | n/v | |
| `add_crossing_to_alumni.sql` | D (+S) | cols Yes; data n/v | |
| `add_industry_spring_2013_2012_2010.sql` | D | n/v | |
| `add_joshua_chase_career_industry.sql` | D | n/v | |
| `add_line_order_to_profiles.sql` | D (+S) | col Yes; data n/v | `profiles.line_order`. |
| `add_meeting_link_to_events.sql` | S | Yes | `events.meeting_link`. |
| `add_payment_method_to_payments.sql` | S | **No** | `payments.payment_method` and `payments.notes` do **not** exist live. Check whether the app expects them. |
| `add_spring_2017_avatar_urls.sql` | D | n/v | |
| `add_spring_2022_fall_2023_avatar_urls.sql` | D | n/v | |
| `add_xi_chapter_alumni.sql` | D | n/v | |
| `admin_chapter_settings_audit_violations.sql` | S+P | Partial | `chapter_settings` and `audit_log` tables are present. `violations` and `member_notes` are **absent**. Its "Service can insert audit_log" (`WITH CHECK (true)`) is **not** live; live has "Authenticated users can insert own audit_log" (`user_id = auth.uid()`), which has no repo source. Its "Admins and e_board can read audit_log" is superseded by the `20261007162911` version. It defines no `chapter_settings` policies; the two live ones have no repo source. |
| `allow_all_users_create_documents.sql` | P | Superseded | "Authenticated users can create documents" is not live. The live INSERT policy is "Users can create documents". |
| `allow_all_users_create_tasks.sql` | P | Superseded (name only) | Same name exists live, but live is `WITH CHECK (auth.uid() IS NOT NULL)` and the file is `auth.uid() = created_by`. **Live is weaker than every repo version** (see §8). |
| `allow_alumni_update_own_profile.sql` | P | Partial | The name exists live with an added `WITH CHECK (user_id = auth.uid())`, which no file has. |
| `alumni_lines_2022_2023_2017_2025_2024.sql` | D (+S) | n/v | |
| `cleanup_duplicate_alumni.sql` | M (D+P) | n/v | Deletes duplicates and re-creates "Authenticated users can view alumni", which matches live. |
| `cleanup_duplicate_profiles.sql` | M | n/v | Deletes duplicate profiles and re-creates `profiles_user_id_key`, which is present live. |
| `cleanup_old_demo_accounts.sql` | M | n/v | **Destructive:** 9 bulk DELETEs across roles, profiles, tasks, events, messages, channels and notifications. |
| `create_avatars_storage.sql` | S+P (storage) | **Yes, exact** | The `avatars` bucket (public, 5 MB, 5 MIME types) and all 5 `storage.objects` avatar policies match live. |
| `create_chat_tables.sql` | S+P | Partial | `channel_members` and its 2 policies are live, and "Authenticated users can create channels" and "Channel creators can update their channels" are live. "Anyone can view public channels" was dropped by `20261007162911`. Its "Users can view messages in accessible channels" is superseded by the `20261007162911` version. |
| `create_documents_storage.sql` | S+P (storage) | **Superseded / dangerous** | Would create a **public** 10 MB bucket and "Public can view documents". Live is a private bucket (created by `20261007163127`) with stricter `TO authenticated` policies, including "Authenticated can view authorized documents", which has no repo source. |
| `create_notifications_system.sql` | S+P | Partial / dangerous | Tables and all 6 policies match live. Its `create_announcement` and `create_notification` trust the caller-supplied `_created_by`, but the **live bodies are hardened** (use `auth.uid()`, validate the link scheme). Re-running it would bring the impersonation bug back. |
| `create_profiles_manually.sql` | M | n/v | Demo profile upserts that select from `auth.users`. |
| `diagnose_profile_issue.sql` | M (diagnostic with a write) | n/a | **Not moved.** Mostly SELECTs, but contains a `DO $$` block that calls `create_demo_profile(...)` and inserts a profile. |
| `document_folders_allow_authenticated_create.sql` | P / U | Equivalent | Duplicate of `20260126120000` (it also drops the legacy "Officers and admins can manage folders"). |
| `ensure_alumni_lines_fall_2023_to_spring_2016.sql` | D (+S) | n/v | |
| `ensure_alumni_locations.sql` | D (+S) | n/v | |
| `ensure_graduation_years.sql` | D | n/v | |
| `ensure_spring_2016_careers.sql` | D | n/v | |
| `ensure_spring_2022_line_4_and_9.sql` | D | n/v | |
| `fix_alumni_duplicates_and_missing_lines.sql` | D (+S) | n/v | |
| `fix_avatar_mapping.sql` | D | n/v | |
| `fix_avatar_wrong_pics_v2.sql` | D | n/v | |
| `fix_avatars_revert_no_pic_add_advisors.sql` | D | n/v | |
| `fix_chase_knox_and_chase_tomlin_avatars.sql` | D | n/v | |
| `fix_committee_chairs.sql` | D (roles) | n/v | Upserts `user_roles` and updates profiles. |
| `fix_jeremiah_profile.sql` | M | n/v | |
| `fix_joshua_carter_and_missing_avatars.sql` | D | n/v | |
| `fix_missing_avatar_emails_and_map.sql` | D | n/v | |
| `fix_profiles_view_policy.sql` | P | **Superseded / dangerous** | Would re-create "Public profiles are viewable by authenticated users" (`auth.uid() IS NOT NULL`), which reopens the profile PII exposure that `20261007162911` closed. |
| `fix_spring_1992_1985_dupes_and_numbering.sql` | D | n/v | |
| `fix_spring_2009_alix_martin.sql` | D | n/v | |
| `fix_task_creation_permissions.sql` | P + function | Superseded | Its function body (longer error message) does **not** match live, and its INSERT policy check (`auth.uid() = created_by`) does not match live. |
| `fix_wrong_avatar_assignments.sql` | D | n/v | |
| `map_all_avatars.sql` | D | n/v | |
| `map_avatars_by_email_from_storage.sql` | D | n/v | |
| `map_avatars_firstname_example_com_pattern.sql` | D | n/v | |
| `map_uploaded_avatars.sql` | D | n/v | |
| `map_uploaded_avatars_2025_2024.sql` | D | n/v | |
| `remove_dne_placeholders.sql` | D | n/v | |
| `remove_duplicate_alumni.sql` | D | n/v | |
| `remove_michael_taylor_fall_2023.sql` | D | n/v | |
| `remove_michael_taylor_white.sql` | D | n/v | |
| `rename_khimarhi_to_kimahri.sql` | D | n/v | |
| `rename_officer_to_e_board_and_document_visibility.sql` | S+P (enum rewrite) | Partial / **dangerous** | The enum is live (`admin, e_board, committee_chairman, member, alumni`), `documents.shared_with uuid[]` is live, and the `has_role` and `check_task_assignment_permission` bodies match live. "Users can update documents" and "Users can delete documents" match live. "Users can view visible documents" and "Users can create documents" exist live in **modified** form. Re-running it runs `DROP TYPE public.app_role CASCADE`, which would drop every live policy and function that depends on `app_role`, including many this file does not re-create. |
| `rename_user_roles.sql` | S+P (enum rewrite) | Historical (applied before the rename above) | Re-running it fails or is destructive (`DROP TYPE`). |
| `restore_chase_joshua_and_chapter_advisor_avatars.sql` | D | n/v | |
| `restore_michael_taylor_white_fall_2023.sql` | D | n/v | |
| `restrict_task_assignment.sql` | function + triggers | **Yes, exact** | The function body and both triggers (including `WHEN (NEW.assigned_to IS DISTINCT FROM OLD.assigned_to)`) match live. |
| `run_in_sql_editor.sql` | S+P | Partial | A "make everything exist" script that is nearly identical to `20260113023130`, plus a `messages.user_id` backfill. Live `messages` has **both** `user_id` and `sender_id`, kept in sync by the `sync_message_sender_user_ids` trigger, which has no repo source. |
| `seed_all_alumni_lines.sql` | D (seed) | n/v | |
| `seed_demo_data.sql` | M (seed) | n/v | Demo seed, including `create_demo_profile(...)` with 7 arguments. That signature matches live. |
| `spring_1993_skip_5_renumber.sql` | D | n/v | |
| `spring_2016_skip_3_renumber.sql` | D | n/v | |
| `update_graduation_years_from_sources.sql` | D | n/v | |
| `update_presley_to_presley_nelson_jr.sql` | D | n/v | |
| `update_spring_2014_line_info.sql` | D (+S) | n/v | |
| `update_spring_2016_line_info.sql` | D (+S) | n/v | |
| `update_spring_2024_graduation_years.sql` | D | n/v | |
| `update_spring_2025_2024_profiles.sql` | D | n/v | |
| `vulnerability_scan_results.sql` | S+P | **Yes, exact** | The table, index and 2 policies match live. The scanner feature has been removed, so this is orphaned (AR-5). `scan_type` comes from `20260126140000`. |

**Moved to `supabase/scripts/diagnostics/`** (category X; see §6): `check_avatar_status.sql`, `diagnose_avatars.sql`, `troubleshoot_avatars.sql`, `verify_documents_setup.sql`, `verify_spring_2024_members.sql`, `verify_spring_2025_members.sql`.

### 3.3 "Never run by hand again" list

| File | Why |
|---|---|
| `rename_officer_to_e_board_and_document_visibility.sql`, `rename_user_roles.sql` | `DROP TYPE app_role` (one with CASCADE) cascades through every RLS policy. |
| `20260113023130_…`, `run_in_sql_editor.sql`, `000_complete_setup.sql` | Re-create "Authenticated users can view channels" and "Authenticated users can view messages", the private-channel leak fixed in `20261007162911`. |
| `fix_profiles_view_policy.sql` | Reopens profile PII to all members. |
| `create_documents_storage.sql` | Makes the documents bucket public with unrestricted read. |
| `create_notifications_system.sql` | Downgrades the hardened `create_announcement` and `create_notification`. |
| `admin_chapter_settings_audit_violations.sql` | "Service can insert audit_log" `WITH CHECK (true)` allows forged audit entries. |
| `20260126120200_…` | Every member can SELECT every document row. |
| `20260126130000_…`, `allow_all_users_create_documents.sql` | Permissive INSERT that bypasses the "only admin/e_board create public docs" rule and the `created_by = auth.uid()` check. |
| `cleanup_old_demo_accounts.sql`, `cleanup_duplicate_*.sql`, `remove_*.sql` | Bulk deletes. |

---

## 4. The 7 repo-only timestamped files

Live policy names on the affected tables, for reference:
- **`document_folders`:** "Authenticated users can create folders" (INSERT, `{authenticated}`, `auth.uid() IS NOT NULL`); "Authenticated users can view folders" (SELECT, `{public}`); "E-Board and admins can manage folders" (ALL, `{public}`); "Users can delete own folders" (DELETE, `{public}`, `created_by = auth.uid()`); "Users can update own folders" (UPDATE, `{public}`, `created_by = auth.uid()`).
- **`documents`:** "Admins can delete documents"; "E-Board and admins can update documents"; "E-Board can delete documents" (`{public}`, `has_role(e_board)`); "Users can create documents" (`{authenticated}`: `created_by = auth.uid()`, and public visibility only for admin/e_board); "Users can delete documents"; "Users can delete own documents" (`{public}`, `created_by = auth.uid()`); "Users can update documents"; "Users can view visible documents" (`{authenticated}`, visibility-aware).

| Version / file | Creates or changes | Present live? | Verdict | Recommendation |
|---|---|---|---|---|
| `20260113023130_8c674232-…` | 7 tables, RLS, 4 updated_at triggers, realtime for `messages`/`direct_messages`, 25 policies. | Tables, columns, triggers and publication are present. Policies present by name: "E-Board and admins can create/update channels", "Admins can delete channels", the 3 DM policies, the 5 folder policies, the 2 signature policies, "E-Board and admins can update documents", "Admins can delete documents", "Users can delete own documents", "E-Board can delete documents", "Admins can delete alumni", "Authenticated users can view alumni". The 3 message write policies are present by name, but live uses `COALESCE(user_id, sender_id)` and this file uses `sender_id`. **Absent:** "Authenticated users can view channels" and "Authenticated users can view messages" (deliberately dropped by `20261007162911`), "Authenticated users can view documents", "Authenticated users can create documents", "E-Board and admins can create documents", "E-Board and admins can manage alumni", "E-Board and admins can update alumni". | **Conflicting.** Running it would re-create the leaky SELECT policies, then error on the first `CREATE POLICY` without `DROP IF EXISTS` ("Admins can delete channels"). | **Do not apply.** Archive it (preferred, no remote change), or record it without running: `supabase migration repair --status applied 20260113023130` |
| `20260126120000_document_folders_allow_authenticated_create` | DROP and CREATE "Authenticated users can create folders", "Users can update own folders", "Users can delete own folders" (no `TO` clause, so `{public}`). | All 3 names are present with identical predicates. Update and delete are identical including roles. Create is `{authenticated}` live and `{public}` here, but it is functionally the same because the predicate requires `auth.uid()`. | **Present (equivalent).** | **Mark applied:** `supabase migration repair --status applied 20260126120000` |
| `20260126120100_documents_allow_creator_and_eboard_delete` | DROP and CREATE "Users can delete own documents", "E-Board can delete documents". | Both are present and **identical** (`{public}`). | **Present (exact).** | **Mark applied:** `supabase migration repair --status applied 20260126120100` |
| `20260126120200_documents_ensure_view_policy` | DROP and CREATE "Authenticated users can view documents" `USING (auth.uid() IS NOT NULL)`. | **Absent.** Live uses "Users can view visible documents". | **Conflicting / weakening.** Permissive policies are OR'd, so every member could read every private or shared document row (names, `file_url`). | **Do not apply.** Archive it, or record without running: `supabase migration repair --status applied 20260126120200` |
| `20260126130000_folders_docs_everyone_and_visibility` | Re-creates the 3 folder policies `TO authenticated`. Adds `documents.visibility` (with CHECK) and `shared_with_roles`. Runs `UPDATE documents SET visibility='private' WHERE visibility IS NULL`. Creates "Authenticated users can create documents" (`auth.uid() IS NOT NULL`) and "Authenticated users can view documents" (visibility-aware). | Columns and `documents_visibility_check` are present. Folder create is `{authenticated}` (matches). Folder update/delete are `{public}` live (this file would change them to `{authenticated}`, same predicate). **Both documents policies are absent.** Live has the stricter "Users can create documents" and the equivalent "Users can view visible documents". | **Partial and conflicting.** The INSERT policy would let any member create `visibility='public'` documents and set `created_by` to someone else. | **Do not apply.** Archive it, or record without running: `supabase migration repair --status applied 20260126130000` |
| `20260126140000_vulnerability_scan_type` | `vulnerability_scan_results.scan_type text` plus a column comment. | Present. The comment text matches exactly. | **Present (exact).** | **Mark applied:** `supabase migration repair --status applied 20260126140000` |
| `20260126150000_profiles_career_fields` | `profiles.current_company`, `current_position`, `industry`, `location`. | All 4 are present. | **Present (exact).** | **Mark applied:** `supabase migration repair --status applied 20260126150000` |

**Summary:** 4 can be marked applied (`120000`, `120100`, `140000`, `150000`). 3 must never execute against live (`20260113023130`, `120200`, `130000`). For those 3, archiving the file is cleaner than recording it as applied, because a local `supabase db reset` would still execute any file left in `migrations/`. Under the baseline plan (§9) all 7 end up archived anyway.

---

## 5. Duplicate-definition analysis

### 5.1 `public.has_role(uuid, app_role)`
Live (`pg_get_functiondef`): `LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'`, body `SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)`. ACL: postgres, anon, authenticated, service_role (no PUBLIC).

| File | Matches live? |
|---|---|
| `20260113013210_remix_migration_from_pg_dump.sql:70` | **Yes**, identical. This is the recorded source. |
| `000_complete_setup.sql:212` | Yes, identical body. |
| `rename_officer_to_e_board_and_document_visibility.sql:108` | Yes, identical body (re-created after the enum swap). |
| `rename_user_roles.sql:35` | Yes, identical body (older enum swap). |
| `20261007163047_…:10-11` | ACL only (REVOKE from PUBLIC, GRANT to anon and authenticated). Matches the live ACL. |

All four bodies are the same text, so there is no "last one wins" ambiguity in the body. The only real difference is the ACL, owned by `20261007163047`.

### 5.2 `public.check_task_assignment_permission()`
Live: plpgsql SECURITY DEFINER `search_path=public`. It raises `'Only E-Board, admins, and committee chairmen can assign tasks to members'` when `assigned_to` is set and the caller is not admin, e_board or committee_chairman. Triggers: `check_task_assignment_on_insert` (BEFORE INSERT) and `check_task_assignment_on_update` (BEFORE UPDATE `WHEN (new.assigned_to IS DISTINCT FROM old.assigned_to)`). ACL: postgres and service_role only.

| File | Matches live? |
|---|---|
| `restrict_task_assignment.sql:4` | **Yes** (same logic and message; triggers identical). |
| `rename_officer_to_e_board_and_document_visibility.sql:299` | **Yes** (same logic and message). |
| `fix_task_creation_permissions.sql:16` | **No.** Its error message adds "You can create the task without assigning it." That version is not live. Superseded. |
| `20261007163006`, `20261007163047` | ACL only; match live. |

### 5.3 `storage.objects` policies
| Live policy | Live definition | Repo source | Match |
|---|---|---|---|
| Public can view avatars | SELECT `{public}` `bucket_id='avatars'` | `create_avatars_storage.sql` | Exact |
| Users can upload their own avatar | INSERT `{public}` folder[1] = uid | `create_avatars_storage.sql` | Exact |
| Users can update their own avatar | UPDATE `{public}` | `create_avatars_storage.sql` | Exact |
| Users can delete their own avatar | DELETE `{public}` | `create_avatars_storage.sql` | Exact |
| Admins can manage all avatars | ALL `{public}` avatars + admin | `create_avatars_storage.sql` | Exact |
| Users can upload documents | INSERT `{authenticated}`, documents bucket, uid not null, folder[1] = uid | `create_documents_storage.sql` (same predicate, no `TO`) | Predicate matches, role differs. Live is the stricter role. |
| Users can update own documents | UPDATE `{authenticated}`, own folder **or admin/e_board** | `create_documents_storage.sql` (own folder only, `{public}`) | **Differs.** No repo source for the live version. |
| Users can delete own documents | DELETE `{authenticated}`, own folder **or admin/e_board** | `create_documents_storage.sql` (own folder only) | **Differs.** No repo source. |
| Authenticated can view authorized documents | SELECT `{authenticated}`, own folder / admin / e_board / matching `documents` row visible to the caller | **none** | No repo source. Replaces the repo's "Public can view documents" (`USING (bucket_id='documents')`), which is **not** live. |

### 5.4 `documents` and `document_folders` policies
| Live policy | Repo definitions | Which file matches live |
|---|---|---|
| documents "Users can view visible documents" | `rename_officer_…` (has an extra `auth.uid() = ANY(shared_with)` branch and an EXISTS role check) | **None exactly.** Live drops the `shared_with` branch and uses array overlap (`&&`) on `shared_with_roles`. Same predicate as the "Authenticated users can view documents" in `20260126130000`. |
| documents "Users can create documents" | `rename_officer_…` (requires `visibility` = private/shared, or public for admin/e_board; **no** `created_by` check) | **None exactly.** Live adds `created_by = auth.uid()` and `COALESCE(visibility,'private')`. Out-of-band hardening. |
| documents "Users can update documents" | `rename_officer_…` | Exact |
| documents "Users can delete documents" | `rename_officer_…` | Exact |
| documents "E-Board and admins can update documents" | `20260113023130`, `run_in_sql_editor.sql` | Exact |
| documents "Admins can delete documents" | `20260113023130`, `run_in_sql_editor.sql` | Exact |
| documents "Users can delete own documents" | `20260113023130`, `20260126120100`, `run_in_sql_editor.sql` | Exact |
| documents "E-Board can delete documents" | `20260113023130`, `20260126120100`, `run_in_sql_editor.sql` | Exact |
| *(not live)* "Authenticated users can view documents" | `000`, `20260113023130`, `20260126120200`, `20260126130000`, `run_in_sql_editor.sql` | Superseded; must stay absent. |
| *(not live)* "Authenticated users can create documents" | `000`, `20260113023130`, `20260126130000`, `allow_all_users_create_documents.sql`, `run_in_sql_editor.sql` | Superseded; must stay absent. |
| *(not live)* "E-Board and admins can create documents" | `20260113023130`, `run_in_sql_editor.sql` | Superseded. |
| folders "Authenticated users can create folders" (`{authenticated}`) | `20260113023130`, `20260126120000`, `run_in_sql_editor.sql`, `document_folders_allow_authenticated_create.sql` (all `{public}`); `20260126130000` (`{authenticated}`) | `20260126130000`'s form matches exactly. The others are equivalent. |
| folders "Users can update own folders", "Users can delete own folders" (`{public}`) | Same 5 files | `20260113023130`, `20260126120000`, `run_in_sql_editor.sql` and `document_folders_allow_authenticated_create.sql` match exactly. `20260126130000` differs only in role. |
| folders "Authenticated users can view folders", "E-Board and admins can manage folders" | `20260113023130`, `run_in_sql_editor.sql` | Exact |

### 5.5 Live objects with no repo source (they were changed out of band)
- **Tables:** `login_attempt_audit`, `vulnerability_scan_audit`.
- **Functions:** `resolve_login_email(text)`, `get_member_directory()`, `get_active_member_count()`, `sync_message_sender_user_ids()` (and its trigger on `messages`). Also the hardened bodies of `create_announcement` and `create_notification`; the orchestrator's `20261025100000` may now cover those two.
- **Columns:** `profiles.phone_public`, and `messages.sender_id` alongside `messages.user_id`.
- **Policies:** alumni "Admins and e_board can insert alumni"; the alumni update policies with WITH CHECK; audit_log "Authenticated users can insert own audit_log"; chapter_settings "Admins and e_board can manage chapter_settings" and "Authenticated users can read chapter_settings"; profiles "Admins and e_board can update any profile"; vulnerability_scan_audit "Admins can read vulnerability_scan_audit"; tasks "Authenticated users can create tasks" in its `auth.uid() IS NOT NULL` form; messages INSERT/UPDATE/DELETE in the `COALESCE(user_id, sender_id)` form; the 3 documents-storage policies above; documents "Users can create documents" and "Users can view visible documents" in their live forms.
- **Indexes (about 20):** for example `events_start_time_idx`, `events_event_type_start_idx`, `tasks_status_idx`, `tasks_due_date_idx`, `tasks_assigned_to_idx`, `tasks_created_by_idx`, `messages_channel_created_idx`, `notifications_user_read_created_idx`, `profiles_user_id_idx`, `user_roles_role_idx`, `user_roles_user_id_idx`, `document_folders_name_idx`, `attendance_checked_in_at_idx`, `attendance_event_id_idx`, `alumni_is_featured_idx`, `login_attempt_audit_hash_created_idx`.
- The two empty `20260716*` history rows are the likely (unrecoverable) record of some of this.

---

## 6. Files moved in this pass

Moved with plain `mv` from `supabase/migrations/` to `supabase/scripts/diagnostics/`. Each file was checked first with comments stripped: none contains CREATE, ALTER, DROP, INSERT, UPDATE, DELETE, GRANT, REVOKE, TRUNCATE or `DO` statements.

1. `check_avatar_status.sql`
2. `diagnose_avatars.sql` (the reference in `docs/UPLOAD_AVATAR_PHOTOS.md` was updated)
3. `troubleshoot_avatars.sql`
4. `verify_documents_setup.sql` (its only INSERT is inside a `--` comment)
5. `verify_spring_2024_members.sql`
6. `verify_spring_2025_members.sql`

Deliberately **not** moved: `diagnose_profile_issue.sql`. It contains a `DO $$` block that calls `create_demo_profile()`, so it writes.

These files read profile and auth data, so they should only be run by an owner in the SQL editor.

---

## 7. Why `supabase db push` is dangerous today

The local migration versions not in remote history are `20260113023130`, `20260126120000`, `20260126120100`, `20260126120200`, `20260126130000`, `20260126140000`, `20260126150000`, and the new `20261025100000`. The last remote version is `20261007163127`.

- **Plain `supabase db push`** sees local versions older than the last remote version and aborts ("Found local migration files to be inserted before the last migration on remote database… Rerun the command with --include-all"). The new security fixes in `20261025*` therefore **cannot be pushed** until this is resolved.
- **`supabase db push --include-all`** (the flag the error tells you to add) runs the files in version order:
  1. `20260113023130` runs `CREATE POLICY "Authenticated users can view channels" … USING (auth.uid() IS NOT NULL)`, which **re-opens the private-channel read leak**. It then reaches `CREATE POLICY "Admins can delete channels"`, which already exists, and errors. The CLI sends each file as one batch, so this file probably rolls back. The push then stops, and every later migration, including the `20261025*` fixes, stays unapplied. If someone "fixes" the error by editing out the failing statements, the leaky SELECT policies on `channels` and `messages` survive.
  2. If it got past that, `20260126120200` would add an all-members SELECT on `documents`.
  3. `20260126130000` would add a permissive INSERT on `documents` that bypasses the public-visibility and `created_by` rules, and would change the folder update/delete policy roles.
- The ~78 untimestamped files are skipped, so a push never applies them. But anyone following the old docs and pasting them into the SQL editor hits the §3.3 hazards.
- **Fresh installs** (`supabase db reset`, a new environment, disaster recovery) fail at `20261007162911` because the objects it references are missing. Even when they get further, they produce a schema that differs materially from live (§5.5).

---

## 8. Other notable findings

- **The live tasks INSERT policy is weaker than every repo version.** Live "Authenticated users can create tasks" is `WITH CHECK (auth.uid() IS NOT NULL)`; both repo files use `auth.uid() = created_by`. Any member can insert a task with someone else's `created_by`, and "Users can update assigned tasks" then gives that person update rights. Low impact, but worth a timestamped fix.
- **`profiles` has two overlapping UPDATE policies:** "Users can update own profile" (`{public}`, from `000`) and "Users can update their own profile" (`{authenticated}`, from remix). They are functionally equivalent (Postgres reuses USING as the check when WITH CHECK is absent). This is redundant, not a hole; drop one in a future migration.
- **`documents` has redundant permissive DELETE policies:** "Admins can delete documents", "E-Board can delete documents", "Users can delete documents" and "Users can delete own documents". Also two UPDATE policies.
- **`rsvps` has overlapping policies** ("Users can manage their own RSVPs" ALL, plus separate INSERT and UPDATE), and `channels` has two INSERT policies (anyone can create their own, and e_board/admin). They are harmless but noisy.
- **`payments.payment_method` and `payments.notes` do not exist live** even though `add_payment_method_to_payments.sql` adds them. Check whether `src/` reads them.
- **`violations` and `member_notes` do not exist live**, but `admin_chapter_settings_audit_violations.sql` defines them. Check whether the Admin panel queries them.
- **`config.toml` `project_id`** is the old Lovable ref `fnadreqdoypkoczysqzt`.

---

## 9. Proposed plan for a reproducible history

> Every step marked **[OWNER APPROVAL]** touches the remote project, rewrites migration history, or moves timestamped files. None of these steps has been done.

### Step 0: done in this pass (local only, no approval needed)
- Diagnostics moved to `supabase/scripts/diagnostics/`.
- This report.

### Step 1: unblock the pending security fixes (interim; choose one) **[OWNER APPROVAL]**
Option A (recommended, no remote writes): move the 7 repo-only files out of `supabase/migrations/` into `supabase/migrations_archive/repo_only_never_applied/`. Local then equals remote history plus the new `20261025*` files, and `supabase db push` would apply only the new fixes. Run `supabase migration list` to confirm.

Option B (keep the files in place and record them on the remote without executing):
```bash
supabase link --project-ref tlvtqddkoqljabjvythl
supabase migration repair --status applied 20260126120000   # effect present (equivalent)
supabase migration repair --status applied 20260126120100   # effect present (exact)
supabase migration repair --status applied 20260126140000   # effect present (exact)
supabase migration repair --status applied 20260126150000   # effect present (exact)
# These three must NEVER execute. Recording them as applied only neutralises db push;
# a local `supabase db reset` would still run them, so prefer archiving (Option A):
supabase migration repair --status applied 20260113023130
supabase migration repair --status applied 20260126120200
supabase migration repair --status applied 20260126130000
supabase migration list    # local and remote columns should now agree
```
Never use `supabase db push --include-all` while these files are in `migrations/`.

### Step 2: generate a schema baseline from live **[OWNER APPROVAL: contacts remote, read-only]**
Do this **after** the pending `20261025*` fixes are pushed, so the baseline includes them.
```bash
supabase link --project-ref tlvtqddkoqljabjvythl
supabase db dump --schema public -f supabase/baseline/public_schema.sql
```
- **Storage caveat:** `supabase db dump --schema public,storage` also dumps Supabase-managed storage tables and functions, and those collide on a fresh project. Instead, dump `public` only and append a hand-written section built from live catalog output:
  - `INSERT INTO storage.buckets … ON CONFLICT DO NOTHING` for `avatars` (public, 5 MB, 5 image types) and `documents` (private, 25 MB, 8 types).
  - The 9 `storage.objects` policies (generate them from `pg_policies WHERE schemaname='storage'`).
- **Also append** objects outside `public` that the app needs:
  - `CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();`
  - `ALTER PUBLICATION supabase_realtime ADD TABLE public.messages, public.direct_messages;`
- Check that function GRANTs and REVOKEs survived the dump: `has_role` for anon and authenticated; `check_task_assignment_permission`, `handle_new_user`, `resolve_login_email` and `create_demo_profile` for postgres and service_role only.
- Combine everything into one file: `supabase/migrations/<T>_remote_baseline.sql`. `<T>` must be **later than every version whose effects the dump contains** (for example the time of the dump) and earlier than any migration written afterwards.
- Do **not** dump data into the repo. The `alumni` and `profiles` tables contain real people's names and contact details. Demo data belongs in `supabase/seed.sql`, built from `seed_demo_data.sql`.
- Verify locally, with no remote writes:
  - `supabase db reset` should build cleanly from the baseline alone.
  - `supabase db diff --linked` (read-only against remote) should show no schema differences.

### Step 3: archive the historical files **[OWNER APPROVAL: rewrites the repo's migration history]**
Move everything that predates the baseline into `supabase/migrations_archive/` (git-tracked, ignored by the CLI). Suggested layout:
- `migrations_archive/recorded_history/`: `000_complete_setup.sql`, `20260113013210_…`, `20260716140000_…`, `20260716150000_…`, the four `20261007*` files, and any `20261025*` files folded into the baseline.
- `migrations_archive/repo_only_never_applied/`: the 7 files from §4.
- `migrations_archive/schema_and_policy_untracked/`: the S and P files from §3.2. Add a README with the §3.3 "never run" warnings.
- `migrations_archive/data_fixes/`: the D and M files (alumni lines, avatars, cleanups, seeds other than `seed.sql`).
- `supabase/scripts/diagnostics/`: already done.

### Step 4: re-point remote history at the baseline **[OWNER APPROVAL: rewrites remote history]**
First, back up the history table (read-only): `select * from supabase_migrations.schema_migrations;` and save the output. Then:
```bash
supabase migration repair --status reverted 000 20260113013210 20260716140000 20260716150000 \
  20261007162911 20261007163006 20261007163047 20261007163127   # plus any 20261025* folded into the baseline
supabase migration repair --status applied <T>                     # the baseline version
supabase migration list                                            # remote = local = [<T>]
```
`repair` only edits `supabase_migrations.schema_migrations`. It never runs or undoes SQL, so the live schema is unchanged.

### Step 5: rules from here on (put these in the README or CONTRIBUTING)
1. **Every schema, policy, grant or function change is one new timestamped migration:** `supabase migration new <name>` → edit → `supabase db reset` locally → PR review → `supabase db push`.
2. **Never hand-edit the live schema in the SQL editor or through MCP `execute_sql`.** If an emergency fix is made by hand, capture it right away as a migration with the same SQL and record it with `supabase migration repair --status applied <version>`.
3. **One-off data fixes** go in `supabase/scripts/data_fixes/` with a date prefix and a header saying where and when they were run, never in `supabase/migrations/`. **Diagnostics** go in `supabase/scripts/diagnostics/`.
4. **Never edit a migration after it has been pushed.** Write a new one.
5. **Use `DROP … IF EXISTS` / `CREATE OR REPLACE` in new migrations**, and never re-create a policy name that a later migration dropped for security reasons.
6. **Add a CI check:**
   - `supabase db reset` must succeed from scratch.
   - Every file in `supabase/migrations/` must match `^[0-9]{14}_[a-z0-9_]+\.sql$`.
   - Optionally, `supabase db diff --linked` must be empty, run against a staging project.
7. Fix `supabase/config.toml` `project_id`. It is only a local label, but `kappakonnect` avoids confusion with the old Lovable ref.
