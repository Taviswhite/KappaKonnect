-- FUNC-1 / SEC-9: channel membership and access control.
--
-- Problems in the live schema this replaces:
--   * channels SELECT references channel_members and channel_members SELECT
--     references channels, so every read raises 42P17 "infinite recursion
--     detected in policy" and Chat cannot list channels at all.
--   * channel_members INSERT only checked user_id = auth.uid(), so anyone who
--     learned a private channel id could add themselves and read it.
--   * messages INSERT never checked channel access, so non-members could post
--     into private channels.
--   * there was no way to leave a channel or remove a member.
--
-- Access model:
--   * Anyone signed in can create a channel; they become its creator.
--   * A channel is "accessible" (read messages, post) if it is public, the
--     caller created it, or the caller is a member.
--   * Creators, admins and e_board "manage" a channel: edit, pin, add/remove
--     members, and see its metadata. Admins/e_board do not get to read private
--     message content unless they are members.
--   * Members may leave; nobody may add themselves to a private channel.
--
-- Helpers are SECURITY DEFINER so policies can consult the other table without
-- re-entering its RLS (which is what caused the recursion).

CREATE OR REPLACE FUNCTION public.is_channel_member(_channel_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.channel_members cm
    WHERE cm.channel_id = _channel_id AND cm.user_id = auth.uid()
  )
$$;

CREATE OR REPLACE FUNCTION public.can_access_channel(_channel_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.channels c
    WHERE c.id = _channel_id
      AND (
        c.is_private = false
        OR c.created_by = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.channel_members cm
          WHERE cm.channel_id = c.id AND cm.user_id = auth.uid()
        )
      )
  )
$$;

CREATE OR REPLACE FUNCTION public.can_manage_channel(_channel_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.channels c
      WHERE c.id = _channel_id AND c.created_by = auth.uid()
    )
  )
$$;

CREATE OR REPLACE FUNCTION public.is_public_channel(_channel_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.channels c WHERE c.id = _channel_id AND c.is_private = false)
$$;

REVOKE ALL ON FUNCTION public.is_channel_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_channel(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_manage_channel(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_public_channel(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_channel_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_access_channel(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_channel(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_public_channel(uuid) TO authenticated, service_role;

-- Pinning is used by the Chat UI but the column never existed live.
ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS is_pinned boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- channels
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can view public channels" ON public.channels;
DROP POLICY IF EXISTS "Authenticated users can view channels" ON public.channels;
DROP POLICY IF EXISTS "Users can view accessible channels" ON public.channels;
DROP POLICY IF EXISTS "Authenticated users can create channels" ON public.channels;
DROP POLICY IF EXISTS "E-Board and admins can create channels" ON public.channels;
DROP POLICY IF EXISTS "Channel creators can update their channels" ON public.channels;
DROP POLICY IF EXISTS "E-Board and admins can update channels" ON public.channels;
DROP POLICY IF EXISTS "Admins can delete channels" ON public.channels;

CREATE POLICY "Users can view accessible channels"
  ON public.channels FOR SELECT
  TO authenticated
  USING (
    is_private = false
    OR created_by = auth.uid()
    OR public.is_channel_member(id)
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  );

CREATE POLICY "Users can create channels they own"
  ON public.channels FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "Channel managers can update channels"
  ON public.channels FOR UPDATE
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  )
  WITH CHECK (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  );

CREATE POLICY "Creators and admins can delete channels"
  ON public.channels FOR DELETE
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
  );

-- A creator must not be able to hand a channel to someone else.
CREATE OR REPLACE FUNCTION public.channels_protect_creator()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Channel creator cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.channels_protect_creator() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS channels_protect_creator ON public.channels;
CREATE TRIGGER channels_protect_creator
  BEFORE UPDATE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.channels_protect_creator();

-- ---------------------------------------------------------------------------
-- channel_members
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can join channels" ON public.channel_members;
DROP POLICY IF EXISTS "Users can view channel members" ON public.channel_members;

CREATE POLICY "Members and managers can view channel members"
  ON public.channel_members FOR SELECT
  TO authenticated
  USING (public.can_access_channel(channel_id) OR public.can_manage_channel(channel_id));

CREATE POLICY "Join public channels or be added by a manager"
  ON public.channel_members FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id IS NOT NULL
    AND channel_id IS NOT NULL
    AND (
      public.can_manage_channel(channel_id)
      OR (user_id = auth.uid() AND public.is_public_channel(channel_id))
    )
  );

CREATE POLICY "Leave a channel or be removed by a manager"
  ON public.channel_members FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.can_manage_channel(channel_id));

CREATE POLICY "Members can update their own read marker"
  ON public.channel_members FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Only the read marker is client-editable; moving a membership row to another
-- channel or user would bypass the INSERT rules above.
REVOKE UPDATE ON public.channel_members FROM anon, authenticated;
GRANT UPDATE (last_read_at) ON public.channel_members TO authenticated;

-- ---------------------------------------------------------------------------
-- messages
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can view messages" ON public.messages;
DROP POLICY IF EXISTS "Users can view messages in accessible channels" ON public.messages;
DROP POLICY IF EXISTS "Authenticated users can send messages" ON public.messages;
DROP POLICY IF EXISTS "Users can update their own messages" ON public.messages;
DROP POLICY IF EXISTS "Users can delete their own messages" ON public.messages;

CREATE POLICY "Users can view messages in accessible channels"
  ON public.messages FOR SELECT
  TO authenticated
  USING (public.can_access_channel(channel_id));

CREATE POLICY "Users can post in accessible channels"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.can_access_channel(channel_id)
  );

CREATE POLICY "Authors can edit their own messages"
  ON public.messages FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND public.can_access_channel(channel_id))
  WITH CHECK (user_id = auth.uid() AND public.can_access_channel(channel_id));

CREATE POLICY "Authors, channel managers and admins can delete messages"
  ON public.messages FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.can_manage_channel(channel_id)
  );

-- Message edits may change the text only, never the channel or author.
REVOKE UPDATE ON public.messages FROM anon, authenticated;
GRANT UPDATE (content) ON public.messages TO authenticated;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_content_length CHECK (char_length(content) <= 4000) NOT VALID;
