-- The 2-arg is_channel_member(_channel_id, _user_id) was an interim hotfix
-- (applied directly against live as an emergency chat-outage fix, recorded
-- as migration 20261025173751) fully superseded by the 1-arg version
-- introduced in 20261025100100_channel_membership_access.sql. No live
-- policy references the 2-arg overload (verified via pg_policies before
-- writing this). Drop the dead overload so there's exactly one
-- is_channel_member signature.
DROP FUNCTION IF EXISTS public.is_channel_member(uuid, uuid);
