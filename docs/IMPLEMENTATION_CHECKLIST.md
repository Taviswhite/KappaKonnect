# Implementation checklist

`[x]` built and tested · `[ ]` outstanding

## Foundation
- [x] Multi-chapter workspaces, isolation, join codes, chapter switching
- [x] Platform ownership and exclusive chapter creation
- [x] Permissions with per-member overrides, committees, audited changes
- [x] Messaging and payments removed from the app
- [x] Chapter settings: about, join code, time zone, attendance threshold, guest retention, committees

## Home and navigation
- [x] Home: chapter photos and videos, shortcuts (careers, documents, scan), announcements, objectives and tasks
- [x] Bottom bar: Home, Events, Members, Tasks, and Admin for people with a permission; everything else is behind the profile button
- [x] Red, black and white theme, one font, forms that rise from the bottom on phones

## Members
- [x] One directory with filters; the advisor and Polemarch lead it, with the E-Board below
- [x] Full profiles with ways to reach someone, limited to what they share (phone, email, mentoring)
- [x] Achievements on profiles
- [x] Roles, permissions, titles, advisors, suspension and removal, only in Admin
- [x] Alumni contact details masked by the database

## Events and check-in
- [x] Events and meetings in one place with filters, list and calendar in the chapter's time zone
- [x] Events open over the list: flyer, RSVP, organizers, photos, tasks, attendance and guests
- [x] Rotating QR codes, scanner, optional location check, guest check-in, corrections, exports
- [x] One attendance calculation
- [ ] Physical-device camera test (owner)

## Chapter work
- [x] Announcements that stay for a set time or until opened
- [x] Moderated photos and videos, reviewed in Admin
- [x] Objectives from events attended, attendance rate, assigned tasks, events run, signed documents or credit
- [x] Subtasks, committee assignment, task history and files
- [x] Document folders with their own access
- [x] Chapter description, founding year and logo
- [x] Analytics and activity log

## Notifications
- [x] Phone notifications for announcements, events, tasks, objectives, post reviews, join requests, role changes and corrected attendance
- [x] Scheduled reminders
- [ ] Notifications in the native iPhone/Android app (needs Apple and Google push credentials)

## Careers
- [x] Mentors with what they can help with, and requests that reach them without showing their contact details
- [x] Jobs shared by alumni and members, removed after their last day

## Documentation
- [x] `ARCHITECTURE.md`: architecture, schema, isolation, auth, roles, onboarding, QR, galleries, tasks, deployment and backups
- [x] Correct the rebuild-from-empty claims in `BACKUP_AND_RECOVERY.md` and `MIGRATION_RECONCILIATION.md`
