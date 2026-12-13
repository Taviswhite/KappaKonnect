
-- BATCH 4 FIX: "Authenticated users can view channels" let ANY logged-in user read
-- ALL channels including private ones, bypassing "Anyone can view public channels".
-- Replace with membership-aware access: public channels, channels you created, or
-- channels you are a member of.
DROP POLICY IF EXISTS "Authenticated users can view channels" ON public.channels;

DROP POLICY IF EXISTS "Anyone can view public channels" ON public.channels;
CREATE POLICY "Users can view accessible channels"
ON public.channels FOR SELECT
TO authenticated
USING (
  is_private = false
  OR created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.channel_members cm
    WHERE cm.channel_id = channels.id AND cm.user_id = auth.uid()
  )
);

-- BATCH 4 FIX: "Authenticated users can view messages" let ANY logged-in user read
-- ALL messages in ALL channels (public or private) plus all DMs-via-channel content.
-- Replace with: messages only in channels the user can access.
DROP POLICY IF EXISTS "Authenticated users can view messages" ON public.messages;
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
        OR EXISTS (
          SELECT 1 FROM public.channel_members cm
          WHERE cm.channel_id = c.id AND cm.user_id = auth.uid()
        )
      )
  )
);

-- BATCH 4 FIX: "Authenticated users can view profiles" exposed email/phone/PII to
-- ANY logged-in user via direct table select, bypassing the masking that
-- get_member_directory() correctly applies. Restrict direct table access to
-- non-sensitive directory fields' owner + admins/e_board; everyone else should use
-- get_member_directory() RPC for masked reads.
DROP POLICY IF EXISTS "Authenticated users can view profiles" ON public.profiles;
CREATE POLICY "Users can view own profile or limited fields via admins"
ON public.profiles FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'e_board'::public.app_role)
);

-- Tighten EXECUTE grants on SECURITY DEFINER functions that have internal auth
-- checks but don't need to be callable by anon at all (advisor WARN cleanup).
REVOKE EXECUTE ON FUNCTION public.create_announcement(text, text, text, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_demo_profile(text, text, text, integer, text, public.app_role, integer) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_member_directory() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_active_member_count() FROM anon;

-- Missing SELECT policy: admins/e_board previously had NO way to read audit_log
-- (only an INSERT-own policy existed), making the audit trail write-only/unusable.
CREATE POLICY "Admins and e_board can read audit_log"
ON public.audit_log FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'e_board'::public.app_role)
);
