-- SEC-1 / SEC-2: codify the secure definitions of create_announcement and
-- create_notification in migration history.
--
-- The untimestamped create_notifications_system.sql trusted a caller-supplied
-- _created_by for authorization (create_announcement) and had no authorization
-- at all (create_notification). The live project was already patched by hand,
-- but nothing in migration history reproduced the fix, so a fresh install or a
-- replay of that file would reintroduce both vulnerabilities.
--
-- Identity always comes from auth.uid(). The _created_by parameter is kept only
-- so existing clients that still send it keep working; it is ignored.

CREATE OR REPLACE FUNCTION public.create_announcement(
  _title text,
  _message text,
  _link text DEFAULT NULL::text,
  _created_by uuid DEFAULT NULL::uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _caller uuid := auth.uid();
  _safe_link text;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT (
    public.has_role(_caller, 'admin'::public.app_role)
    OR public.has_role(_caller, 'e_board'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Only E-Board and admins can create announcements' USING ERRCODE = '42501';
  END IF;

  IF _title IS NULL OR char_length(btrim(_title)) = 0 OR char_length(_title) > 200 THEN
    RAISE EXCEPTION 'Announcement title must be 1-200 characters' USING ERRCODE = '22023';
  END IF;
  IF _message IS NULL OR char_length(btrim(_message)) = 0 OR char_length(_message) > 2000 THEN
    RAISE EXCEPTION 'Announcement message must be 1-2000 characters' USING ERRCODE = '22023';
  END IF;

  -- Relative paths or https only (blocks javascript:, data:, http: etc.).
  IF _link IS NULL OR btrim(_link) = '' THEN
    _safe_link := NULL;
  ELSIF char_length(_link) <= 2048 AND (_link ~* '^https://' OR _link ~ '^/[^/]') THEN
    _safe_link := _link;
  ELSE
    RAISE EXCEPTION 'Invalid announcement link' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  SELECT u.id, _title, _message, 'announcement', _safe_link, _caller
  FROM auth.users u;
END;
$function$;

COMMENT ON FUNCTION public.create_announcement(text, text, text, uuid) IS
  'Admin/e_board only. Sender is always auth.uid(); _created_by is ignored and kept for client compatibility.';

CREATE OR REPLACE FUNCTION public.create_notification(
  _user_id uuid,
  _title text,
  _message text,
  _type text DEFAULT 'system'::text,
  _link text DEFAULT NULL::text,
  _created_by uuid DEFAULT NULL::uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _caller uuid := auth.uid();
  _notification_id uuid;
  _safe_link text;
  _safe_type text;
BEGIN
  IF _caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Recipient is required' USING ERRCODE = '22023';
  END IF;

  -- Members may only notify themselves (e.g. reminders); targeting anyone else
  -- requires admin or e_board.
  IF _user_id IS DISTINCT FROM _caller
     AND NOT (
       public.has_role(_caller, 'admin'::public.app_role)
       OR public.has_role(_caller, 'e_board'::public.app_role)
     ) THEN
    RAISE EXCEPTION 'Insufficient privileges to create notifications for other users' USING ERRCODE = '42501';
  END IF;

  IF _title IS NULL OR char_length(btrim(_title)) = 0 OR char_length(_title) > 200 THEN
    RAISE EXCEPTION 'Notification title must be 1-200 characters' USING ERRCODE = '22023';
  END IF;
  IF _message IS NULL OR char_length(btrim(_message)) = 0 OR char_length(_message) > 2000 THEN
    RAISE EXCEPTION 'Notification message must be 1-2000 characters' USING ERRCODE = '22023';
  END IF;

  _safe_type := COALESCE(_type, 'system');
  IF _safe_type NOT IN ('announcement', 'event', 'task', 'message', 'member', 'system') THEN
    _safe_type := 'system';
  END IF;

  IF _link IS NULL OR btrim(_link) = '' THEN
    _safe_link := NULL;
  ELSIF char_length(_link) <= 2048 AND (_link ~* '^https://' OR _link ~ '^/[^/]') THEN
    _safe_link := _link;
  ELSE
    _safe_link := NULL;
  END IF;

  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  VALUES (_user_id, _title, _message, _safe_type, _safe_link, _caller)
  RETURNING id INTO _notification_id;

  RETURN _notification_id;
END;
$function$;

COMMENT ON FUNCTION public.create_notification(uuid, text, text, text, text, uuid) IS
  'Self-notification for any member; other recipients require admin/e_board. Sender is always auth.uid(); _created_by is ignored.';

REVOKE ALL ON FUNCTION public.create_announcement(text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_announcement(text, text, text, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.create_notification(uuid, text, text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, uuid) TO authenticated, service_role;

-- Direct inserts by admin/e_board previously accepted any created_by, so one
-- officer could attribute a notification to another. Pin it to the caller.
DROP POLICY IF EXISTS "E-Board and admins can create notifications" ON public.notifications;
CREATE POLICY "E-Board and admins can create notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'e_board'::public.app_role))
    AND (created_by IS NULL OR created_by = auth.uid())
  );
