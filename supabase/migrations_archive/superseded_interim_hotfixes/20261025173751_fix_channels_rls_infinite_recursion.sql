-- Emergency hotfix applied directly against the live project on 2026-10-25
-- (discovered via a mobile-width UI pass: Chat was returning HTTP 500 with
-- Postgres error 42P17 "infinite recursion detected in policy for relation
-- channels"). The "Users can view accessible channels" policy introduced in
-- 20261007162911 checked channel_members, whose own "Users can view channel
-- members" policy checked back into channels, so every read of either table
-- recursed into the other's RLS evaluation.
--
-- This migration's net effect is fully superseded by
-- 20261025100100_channel_membership_access.sql, which replaces all three
-- policies below with a more complete membership model (leave/remove,
-- public-channel self-join, admin/e_board override) built on its own
-- single-argument is_channel_member(uuid). The two-argument overload this
-- file creates is dropped as dead code by
-- 20261213035228_drop_superseded_is_channel_member_overload.sql once that
-- later migration makes it unreachable. Recorded here, in its original form,
-- for migration-history accuracy — not because anything still depends on it.

CREATE OR REPLACE FUNCTION public.is_channel_member(_channel_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.channel_members cm
    WHERE cm.channel_id = _channel_id AND cm.user_id = _user_id
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_channel_member(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_channel_member(uuid, uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "Users can view accessible channels" ON public.channels;
CREATE POLICY "Users can view accessible channels"
ON public.channels FOR SELECT
TO authenticated
USING (
  is_private = false
  OR created_by = auth.uid()
  OR public.is_channel_member(id, auth.uid())
);

DROP POLICY IF EXISTS "Users can view channel members" ON public.channel_members;
CREATE POLICY "Users can view channel members"
ON public.channel_members FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.channels c
    WHERE c.id = channel_members.channel_id
      AND (c.is_private = false OR c.created_by = auth.uid())
  )
  OR user_id = auth.uid()
);

DROP POLICY IF EXISTS "Users can view messages in accessible channels" ON public.messages;
CREATE POLICY "Users can view messages in accessible channels"
ON public.messages FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.channels c
    WHERE c.id = messages.channel_id
      AND (
        c.is_private = false
        OR c.created_by = auth.uid()
        OR public.is_channel_member(c.id, auth.uid())
      )
  )
);
