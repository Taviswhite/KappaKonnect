# How KappaKonnect works

React 18 + Vite + TypeScript, on Supabase (Postgres, Auth, Storage, Edge Functions), hosted on Vercel. The iPhone and Android projects wrap the same app with Capacitor.

**The one rule:** the database decides who may see or change anything. Screens hide what a person cannot use, but hiding is never the protection. Every rule lives in a migration and has a test in `supabase/tests/db`.

## Code map

| Where | What |
|---|---|
| `src/pages` | One file per screen |
| `src/lib` | Data and rules shared by screens (`events`, `tasks`, `requirements`, `directory`, `feed`, `documents`, `permissions`, `push`, `time`) |
| `src/components/<area>` | Pieces of a screen; `ui` holds the generic ones |
| `src/sw.ts` | Service worker: app files, notifications |
| `supabase/migrations` | The database, in order |
| `supabase/functions` | `login-with-identifier`, `delete-account`, `send-push` |
| `supabase/tests/db` | Rules tested against a real Postgres engine (PGlite) |

## Chapters and isolation

- `chapters` holds each chapter; `chapter_memberships` links accounts to chapters with a role, title and status (`pending`, `active`, `suspended`). A person can belong to several and switches in the account menu.
- Every chapter-owned table has `chapter_id`. Row-level security checks it with `in_chapter()`; the id the browser sends is only a filter. `prevent_chapter_change` stops a row moving to another chapter.
- Files live in private buckets, in folders named after the chapter, and are opened through links that expire. `avatars` is the only public bucket.
- An inactive chapter grants nothing to anyone.

## Creating chapters and joining

- Only the platform owner (`platform_owners`, set directly in the database) can create chapters, at `/platform`. Names are normalised, and aliases checked, so one real chapter has one record.
- Members join at `/join` with the chapter's code. Codes are random, can be replaced under Administration → Chapter, and wrong guesses are limited. With "Approve new members" on, people wait as `pending`.

## Signing in

Supabase Auth handles passwords and sessions. `login-with-identifier` allows other identifiers, gives the same answer for every failure and limits attempts. `delete-account` removes the caller's own account; chapter records stay without their name.

## Roles and permissions

Roles: `admin`, `e_board`, `committee_chairman`, `member`, `alumni`. Each gives defaults for nine permissions (`manage_events`, `manage_announcements`, `moderate_feed`, `manage_tasks`, `manage_requirements`, `manage_documents`, `manage_members`, `view_analytics`, `use_tasks`). An admin can allow or block any of them for one person (`member_permissions`). `has_permission()` is the check used everywhere. Admins always have all of them.

Being a committee's chair (`committee_members.is_chair`) gives control of that committee's roster, tasks, events and folder, and nothing else. Role, title, permission and committee changes are written to `audit_log`.

## Events and check-in

1. The organizer's screen calls `issue_checkin_code` every 20 seconds. Each code lasts 45 seconds.
2. Scanning opens `/c/<code>`. `open_checkin` swaps the code for a single-use ticket lasting 10 minutes, so signing in is not a race.
3. `check_in` (members) or `guest_check_in` (guests) uses the ticket. The server checks the time window, membership, invitation and, if turned on, distance.

Codes and tickets are stored only as hashes. The QR code holds a random code and no event or member details. Location is checked once and not stored; a phone can lie about it, so it is an extra check and never the only one. A code forwarded within seconds could still be used by someone elsewhere.

Attendance is written only by these functions and by `set_attendance`, which needs a reason. Guests are stored apart from members and deleted after the chapter's retention period.

**Attendance rate** has one definition, `attendance_facts`: events that required attendance, were held, were for that member, and happened after they joined. Rate = attended ÷ (expected − excused). Profile, analytics, requirements and violations all read from it. No counted events means no rate, not 0%.

## Feed, galleries and achievements

`submit_post` creates every post as `pending`, including a leader's. `moderate_post` approves, rejects, features or archives. An event's gallery is the approved posts with its `event_id`, limited by `media_limit`, and visible to whoever can see the event. Photos are re-encoded in the browser, which removes location data; videos are not.

## Tasks

`parent_id` nests tasks up to five levels. A task can belong to a committee and an event, wait for another task, and repeat.

| | Change anything, delete | Update status |
|---|---|---|
| Task managers, its creator, its committee's chair (or those of a task above it) | yes | yes |
| The person assigned; the committee, while nobody is | no | yes |

`check_task` enforces this and refuses to finish a task that is waiting or has open subtasks. `task_activity` is written by triggers; people can only add comments.

## Objectives

Called `requirements` in the database.

Measured from records by `requirement_standing`, never stored: events attended, attendance rate, finished tasks that someone else assigned, events created or organized, a signed document, or credit given by a leader. Exemptions, extra time and credit are rows in `requirement_records` with a reason and an author, and are audited.

## Documents

A folder is open to everyone, current members, the E-Board, or one committee. A document is never more visible than its folder. A signed document's file cannot be replaced.

## Notifications

Everything that tells someone something inserts into `notifications`. A trigger hands new rows to the `send-push` function, which sends them to that person's devices unless they turned that kind off. Its keys and secret are in `push_config`, which no client can read. A delivery failure never undoes the original action.

`pg_cron` runs `send_reminders` every 15 minutes (tasks, requirements, events; once per deadline, 9 am to 9 pm chapter time except an event about to start) and `purge-old-guests` daily.

The Capacitor apps do not receive push yet: that needs Apple and Google push credentials.

## Times

Stored in UTC. Events use their own zone or the chapter's; other dates use the chapter's. `src/lib/time.ts` converts both ways and rejects times that daylight saving skips.

## Releasing

1. Work on a branch. Run `npm run type-check`, `npm run lint`, `npm test`, `npm run build`.
2. If there is a migration, apply it to the live project first, then rename the file to the version recorded in `supabase_migrations.schema_migrations`, and regenerate `src/integrations/supabase/types.ts`.
3. Merge to `main`. Vercel deploys it.

Do not run `supabase db push`; see `MIGRATION_RECONCILIATION.md`. Backups: see `BACKUP_AND_RECOVERY.md`.

## Organizers, sharing and notices

- `event_organizers` lets chosen members run one event. `can_manage_event()` includes them, so check-in codes, attendance, guests and editing all follow.
- `profiles.phone_public`, `email_public` and `mentoring` are each person's own choice. `get_directory()` applies them; leaders always see contact details.
- An announcement with `show_until` stays on Home until then. Without it, `announcement_reads` hides it from each member once they open it.
- `membership_notice` and `event_notice` tell people about join requests, role changes, restored access, corrected attendance and being made an organizer.
- Suspending sets `chapter_memberships.status` to `suspended`; every access rule requires `active`.
- `job_posts` are readable inside the chapter and hidden after `closes_on`. `ask_mentor()` sends a mentor the message with the asker's email, once a week per mentor and five a day.
