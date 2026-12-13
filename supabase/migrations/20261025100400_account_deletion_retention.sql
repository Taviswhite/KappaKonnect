-- SEC-5: deleting an account must not destroy other members' records or the
-- audit trail.
--
-- Several foreign keys to auth.users declared ON DELETE SET NULL on columns
-- that are NOT NULL (audit_log.user_id, direct_messages.sender_id/recipient_id),
-- and events/tasks used NO ACTION. Deleting a user therefore failed, so the
-- delete-account function hard-deleted the user's DMs (including the other
-- participant's copy) and audit rows first.
--
-- With these columns nullable and the FKs set to SET NULL, deleting the auth
-- user is one atomic statement: rows owned by others survive with the departed
-- user anonymised to NULL. Nothing in this migration deletes data.
--
-- Deliberately unchanged (product/legal decision, see remediation tracker):
--   messages.user_id is NOT NULL ... ON DELETE CASCADE, so a departing member's
--   own channel posts are removed with the account.

ALTER TABLE public.audit_log ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.direct_messages ALTER COLUMN sender_id DROP NOT NULL;
ALTER TABLE public.direct_messages ALTER COLUMN recipient_id DROP NOT NULL;

ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_created_by_fkey;
ALTER TABLE public.events
  ADD CONSTRAINT events_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_created_by_fkey;
ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_assigned_to_fkey;
ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL;
