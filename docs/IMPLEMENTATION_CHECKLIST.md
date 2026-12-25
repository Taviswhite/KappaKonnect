# Implementation checklist

`[x]` built and tested · `[ ]` outstanding

## Foundation
- [x] Multi-chapter workspaces, isolation, join codes, chapter switching
- [x] Platform ownership and exclusive chapter creation
- [x] Permissions with per-member overrides, committees, audited changes
- [x] Messaging and payments removed from the app
- [x] Permission, committee and chapter-settings screens (time zone, attendance threshold, guest retention)

## Home and navigation
- [x] Home limited to chapter photos, pending actions, announcements and tasks
- [x] Advisors, E-Board, featured alumni, member counts and calendar removed from Home
- [x] Scanner as its own button beside the bottom bar (top of the sidebar on desktop)
- [x] "People" renamed to "Members"

## Members
- [x] One directory: Active (E-Board, officers, general members), E-Board, Officers, Advisors, Alumni
- [x] Office titles and advisor flags stored per chapter; hard-coded names removed
- [x] Alumni contact details masked by the database
- [x] Alumni menu and home, achievements in the feed (not yet live)

## Events and check-in
- [x] Meetings merged into Events; tabs, type filter, list and month/week calendar in the chapter's time zone
- [x] Event page, flyers and covers, RSVP, cancel, delete
- [x] Rotating QR codes, scanner, optional location check, guest check-in, corrections, exports
- [x] One attendance calculation
- [x] Tasks linked to an event (not yet live)
- [x] Event galleries (not yet live)
- [ ] Physical-device camera test (owner)

## Outstanding features
- [x] Announcements: edit, pin, archive
- [x] Moderated activity feed with photos and video
- [x] Requirements with deadlines, progress and exceptions (not yet live)
- [x] Subtasks, committee assignment, task history and files (not yet live)
- [x] Document folder permissions (not yet live)
- [x] Phone notifications for announcements, events, tasks and post reviews
- [x] Scheduled reminders (not yet live)
- [ ] Notifications in the native iPhone/Android app (needs Apple and Google push credentials)
- [x] Leadership analytics (not yet live)
- [x] Simplified Administration (not yet live)

## Documentation
- [x] `ARCHITECTURE.md`: architecture, schema, isolation, auth, roles, onboarding, QR, galleries, tasks, deployment and backups
- [x] Correct the rebuild-from-empty claims in `BACKUP_AND_RECOVERY.md` and `MIGRATION_RECONCILIATION.md`
