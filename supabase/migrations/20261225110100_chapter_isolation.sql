-- Scopes every remaining table, RPC and storage path to a chapter.
-- Policies are dropped by table, not by name: a leftover permissive policy
-- would be OR'd with the new ones and silently reopen access.

CREATE FUNCTION public.default_chapter_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT id FROM public.chapters WHERE settings->>'is_default' = 'true' $$;

-- Legacy "global" roles now mean "that role in the default chapter".
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.has_chapter_role(_user_id, public.default_chapter_id(), _role) $$;

CREATE FUNCTION public.in_chapter(_chapter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.is_chapter_member(auth.uid(), _chapter_id) $$;

CREATE FUNCTION public.is_chapter_officer(_chapter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.has_chapter_role(auth.uid(), _chapter_id, 'admin') OR public.has_chapter_role(auth.uid(), _chapter_id, 'e_board')
$$;

CREATE FUNCTION public.shares_chapter_with(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.chapter_memberships m
    WHERE m.user_id = _user_id AND m.status = 'active' AND public.in_chapter(m.chapter_id))
$$;

-- Pending members count, so officers can review who is asking to join.
CREATE FUNCTION public.is_officer_over(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.chapter_memberships m
    WHERE m.user_id = _user_id AND public.is_chapter_officer(m.chapter_id))
$$;

-- Storage folders are text; compare as text so a malformed name cannot raise.
CREATE FUNCTION public.is_officer_over_folder(_folder text, _admin_only boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.chapter_memberships m
    WHERE m.user_id::text = _folder AND CASE WHEN _admin_only
      THEN public.has_chapter_role(auth.uid(), m.chapter_id, 'admin') ELSE public.is_chapter_officer(m.chapter_id) END)
$$;

CREATE FUNCTION public.in_event_chapter(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.events e WHERE e.id = _event_id AND public.in_chapter(e.chapter_id)) $$;

CREATE FUNCTION public.is_event_officer(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.events e WHERE e.id = _event_id AND public.is_chapter_officer(e.chapter_id)) $$;

-- Records cannot be moved between chapters.
CREATE FUNCTION public.prevent_chapter_change()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.chapter_id IS DISTINCT FROM OLD.chapter_id THEN
    RAISE EXCEPTION 'Records cannot move between chapters' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DO $$
DECLARE t text; p record;
BEGIN
  FOREACH t IN ARRAY ARRAY['events','tasks','documents','document_folders','alumni','violations'] LOOP
    EXECUTE format('CREATE TRIGGER prevent_chapter_change BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.prevent_chapter_change()', t);
  END LOOP;
  FOR p IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' AND tablename IN (
    'events','tasks','attendance','rsvps','alumni','documents','document_folders','document_signatures',
    'profiles','user_roles','audit_log','chapter_settings','notifications','direct_messages','chapter_memberships')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- Events
CREATE POLICY events_select ON public.events FOR SELECT TO authenticated USING (public.in_chapter(chapter_id));
CREATE POLICY events_insert ON public.events FOR INSERT TO authenticated WITH CHECK (
  created_by = auth.uid() AND (public.is_chapter_officer(chapter_id) OR public.has_chapter_role(auth.uid(), chapter_id, 'committee_chairman')));
CREATE POLICY events_update ON public.events FOR UPDATE TO authenticated
  USING (public.in_chapter(chapter_id) AND (public.is_chapter_officer(chapter_id) OR created_by = auth.uid()));
CREATE POLICY events_delete ON public.events FOR DELETE TO authenticated
  USING (public.in_chapter(chapter_id) AND (public.has_chapter_role(auth.uid(), chapter_id, 'admin') OR created_by = auth.uid()));

-- Tasks
CREATE POLICY tasks_select ON public.tasks FOR SELECT TO authenticated USING (public.in_chapter(chapter_id));
CREATE POLICY tasks_insert ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.in_chapter(chapter_id));
CREATE POLICY tasks_update ON public.tasks FOR UPDATE TO authenticated
  USING (public.in_chapter(chapter_id) AND (assigned_to = auth.uid() OR created_by = auth.uid() OR public.is_chapter_officer(chapter_id)));
CREATE POLICY tasks_delete ON public.tasks FOR DELETE TO authenticated
  USING (public.in_chapter(chapter_id) AND (created_by = auth.uid() OR public.is_chapter_officer(chapter_id)));

CREATE OR REPLACE FUNCTION public.check_task_assignment_permission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.assigned_to IS NOT NULL THEN
    IF NOT (public.is_chapter_officer(NEW.chapter_id) OR public.has_chapter_role(auth.uid(), NEW.chapter_id, 'committee_chairman')) THEN
      RAISE EXCEPTION 'Only E-Board, admins, and committee chairmen can assign tasks to members';
    END IF;
    IF NOT public.is_chapter_member(NEW.assigned_to, NEW.chapter_id) THEN
      RAISE EXCEPTION 'Tasks can only be assigned to members of this chapter';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Attendance and RSVPs
CREATE POLICY attendance_select ON public.attendance FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.in_event_chapter(event_id));
CREATE POLICY attendance_self_insert ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.in_event_chapter(event_id));
CREATE POLICY attendance_officers ON public.attendance FOR ALL TO authenticated
  USING (public.is_event_officer(event_id)) WITH CHECK (public.is_event_officer(event_id));
CREATE POLICY rsvps_select ON public.rsvps FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.in_event_chapter(event_id));
CREATE POLICY rsvps_own ON public.rsvps FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND public.in_event_chapter(event_id));

-- Alumni
CREATE POLICY alumni_select ON public.alumni FOR SELECT TO authenticated USING (public.in_chapter(chapter_id));
CREATE POLICY alumni_insert ON public.alumni FOR INSERT TO authenticated WITH CHECK (public.is_chapter_officer(chapter_id));
CREATE POLICY alumni_update ON public.alumni FOR UPDATE TO authenticated
  USING (public.is_chapter_officer(chapter_id) OR (user_id = auth.uid() AND public.in_chapter(chapter_id)));
CREATE POLICY alumni_delete ON public.alumni FOR DELETE TO authenticated
  USING (public.has_chapter_role(auth.uid(), chapter_id, 'admin'));

-- Documents
CREATE OR REPLACE FUNCTION public.can_view_document(_doc public.documents)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.in_chapter(_doc.chapter_id) AND (
    _doc.visibility = 'public'
    OR _doc.created_by = auth.uid()
    OR public.is_chapter_officer(_doc.chapter_id)
    OR (_doc.visibility = 'shared' AND EXISTS (
      SELECT 1 FROM public.chapter_memberships m
      WHERE m.user_id = auth.uid() AND m.chapter_id = _doc.chapter_id AND m.role::text = ANY (_doc.shared_with_roles))))
$$;
CREATE OR REPLACE FUNCTION public.can_read_document_object(_object_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    split_part(_object_name, '/', 1) = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.documents d WHERE d.file_url = _object_name AND public.can_view_document(d)))
$$;
CREATE POLICY documents_select ON public.documents FOR SELECT TO authenticated USING (public.can_view_document(documents));
CREATE POLICY documents_insert ON public.documents FOR INSERT TO authenticated WITH CHECK (
  created_by = auth.uid() AND public.in_chapter(chapter_id)
  AND (coalesce(visibility, 'private') <> 'public' OR public.is_chapter_officer(chapter_id)));
CREATE POLICY documents_update ON public.documents FOR UPDATE TO authenticated
  USING (public.in_chapter(chapter_id) AND (created_by = auth.uid() OR public.is_chapter_officer(chapter_id)))
  WITH CHECK (public.in_chapter(chapter_id) AND (public.is_chapter_officer(chapter_id)
    OR (created_by = auth.uid() AND coalesce(visibility, 'private') <> 'public')));
CREATE POLICY documents_delete ON public.documents FOR DELETE TO authenticated
  USING (public.in_chapter(chapter_id) AND (created_by = auth.uid() OR public.is_chapter_officer(chapter_id)));

-- A row may only point at a file its author uploaded; otherwise anyone could
-- claim another member's path and gain read access through can_view_document.
CREATE FUNCTION public.check_document_file_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.file_url IS NOT NULL AND NEW.file_url !~* '^https?://'
     AND (TG_OP = 'INSERT' OR NEW.file_url IS DISTINCT FROM OLD.file_url)
     AND split_part(NEW.file_url, '/', 1) <> auth.uid()::text THEN
    RAISE EXCEPTION 'Documents must reference a file you uploaded' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_document_file_owner BEFORE INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.check_document_file_owner();

CREATE POLICY folders_select ON public.document_folders FOR SELECT TO authenticated USING (public.in_chapter(chapter_id));
CREATE POLICY folders_insert ON public.document_folders FOR INSERT TO authenticated
  WITH CHECK (public.in_chapter(chapter_id) AND (created_by IS NULL OR created_by = auth.uid()));
CREATE POLICY folders_update ON public.document_folders FOR UPDATE TO authenticated
  USING (public.is_chapter_officer(chapter_id) OR (created_by = auth.uid() AND public.in_chapter(chapter_id)));
CREATE POLICY folders_delete ON public.document_folders FOR DELETE TO authenticated
  USING (public.is_chapter_officer(chapter_id) OR (created_by = auth.uid() AND public.in_chapter(chapter_id)));

CREATE POLICY signatures_select ON public.document_signatures FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_id));
CREATE POLICY signatures_insert ON public.document_signatures FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_id));

DROP POLICY IF EXISTS "Users can delete own documents" ON storage.objects;
CREATE POLICY "Users can delete own documents" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_officer_over_folder((storage.foldername(name))[1])));
DROP POLICY IF EXISTS "Users can update own documents" ON storage.objects;
CREATE POLICY "Users can update own documents" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Admins can manage all avatars" ON storage.objects;
CREATE POLICY "Admins can manage all avatars" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'avatars' AND public.is_officer_over_folder((storage.foldername(name))[1], true));

-- People
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_officer_over(user_id));
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_officer_over(user_id));

CREATE POLICY user_roles_select ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (public.in_chapter(public.default_chapter_id()) AND public.is_chapter_member(user_id, public.default_chapter_id())));
CREATE POLICY user_roles_admin ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND public.is_chapter_member(user_id, public.default_chapter_id()));

CREATE POLICY memberships_select ON public.chapter_memberships FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_chapter_officer(chapter_id) OR (status = 'active' AND public.in_chapter(chapter_id)));
CREATE POLICY memberships_update ON public.chapter_memberships FOR UPDATE TO authenticated
  USING (public.has_chapter_role(auth.uid(), chapter_id, 'admin') AND user_id <> auth.uid());
CREATE POLICY memberships_delete ON public.chapter_memberships FOR DELETE TO authenticated
  USING (public.has_chapter_role(auth.uid(), chapter_id, 'admin') AND user_id <> auth.uid());

DROP FUNCTION IF EXISTS public.get_member_directory();
CREATE FUNCTION public.get_member_directory(_chapter_id uuid DEFAULT NULL)
RETURNS TABLE (id uuid, user_id uuid, full_name text, email text, phone text, phone_public boolean, avatar_url text,
  graduation_year integer, committee text, chapter text, bio text, line_name text, line_order integer, crossing_year integer,
  linkedin_url text, current_company text, current_position text, industry text, location text,
  created_at timestamptz, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _target uuid := coalesce(_chapter_id, public.default_chapter_id());
  _officer boolean := public.is_chapter_officer(_target);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  IF NOT public.in_chapter(_target) THEN RETURN; END IF;
  RETURN QUERY
  SELECT p.id, p.user_id, p.full_name,
    CASE WHEN p.user_id = auth.uid() OR _officer THEN p.email END,
    CASE WHEN p.user_id = auth.uid() OR _officer OR p.phone_public THEN p.phone END,
    p.phone_public, p.avatar_url, p.graduation_year, p.committee, p.chapter, p.bio, p.line_name, p.line_order,
    p.crossing_year, p.linkedin_url, p.current_company, p.current_position, p.industry, p.location, p.created_at, p.updated_at
  FROM public.profiles p JOIN public.chapter_memberships m ON m.user_id = p.user_id
  WHERE m.chapter_id = _target AND m.status = 'active';
END $$;

DROP FUNCTION IF EXISTS public.get_active_member_count();
CREATE FUNCTION public.get_active_member_count(_chapter_id uuid DEFAULT NULL)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT count(*)::integer FROM public.chapter_memberships m
  WHERE m.chapter_id = coalesce(_chapter_id, public.default_chapter_id())
    AND public.in_chapter(m.chapter_id) AND m.status = 'active' AND m.role NOT IN ('admin', 'alumni')
$$;

-- Settings (one legacy row, owned by the default chapter)
CREATE POLICY chapter_settings_select ON public.chapter_settings FOR SELECT TO authenticated USING (public.in_chapter(public.default_chapter_id()));
CREATE POLICY chapter_settings_manage ON public.chapter_settings FOR ALL TO authenticated USING (public.is_chapter_officer(public.default_chapter_id()));

-- Audit: rows without a chapter are visible to the platform owner only.
DO $$ BEGIN
  EXECUTE format('ALTER TABLE public.audit_log ALTER COLUMN chapter_id SET DEFAULT %L', public.default_chapter_id());
END $$;
CREATE POLICY audit_log_select ON public.audit_log FOR SELECT TO authenticated
  USING (public.is_platform_owner() OR public.is_chapter_officer(chapter_id));
CREATE POLICY audit_log_insert ON public.audit_log FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.in_chapter(chapter_id));

-- Notifications
CREATE POLICY notifications_select ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (user_id IS NULL AND public.in_chapter(public.default_chapter_id())));
CREATE POLICY notifications_insert ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.is_officer_over(user_id) AND (created_by IS NULL OR created_by = auth.uid()));
CREATE POLICY notifications_update ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY notifications_delete ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP FUNCTION public.create_announcement(text, text, text, uuid);
CREATE FUNCTION public.create_announcement(
  _title text, _message text, _link text DEFAULT NULL, _created_by uuid DEFAULT NULL, _chapter_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _caller uuid := auth.uid();
  _target uuid := coalesce(_chapter_id, public.default_chapter_id());
  _safe_link text := nullif(btrim(_link), '');
BEGIN
  IF _caller IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  IF NOT public.is_chapter_officer(_target) THEN
    RAISE EXCEPTION 'Only E-Board and admins can create announcements' USING ERRCODE = '42501';
  END IF;
  IF _title IS NULL OR char_length(btrim(_title)) = 0 OR char_length(_title) > 200 THEN
    RAISE EXCEPTION 'Announcement title must be 1-200 characters' USING ERRCODE = '22023';
  END IF;
  IF _message IS NULL OR char_length(btrim(_message)) = 0 OR char_length(_message) > 2000 THEN
    RAISE EXCEPTION 'Announcement message must be 1-2000 characters' USING ERRCODE = '22023';
  END IF;
  IF _safe_link IS NOT NULL AND NOT (char_length(_safe_link) <= 2048 AND (_safe_link ~* '^https://' OR _safe_link ~ '^/[^/]')) THEN
    RAISE EXCEPTION 'Invalid announcement link' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  SELECT m.user_id, _title, _message, 'announcement', _safe_link, _caller
  FROM public.chapter_memberships m WHERE m.chapter_id = _target AND m.status = 'active';
END $$;
COMMENT ON FUNCTION public.create_announcement(text, text, text, uuid, uuid) IS
  'Chapter officers only; reaches active members of that chapter. Sender is always auth.uid(); _created_by is ignored.';

CREATE OR REPLACE FUNCTION public.create_notification(
  _user_id uuid, _title text, _message text, _type text DEFAULT 'system', _link text DEFAULT NULL, _created_by uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _caller uuid := auth.uid();
  _id uuid;
BEGIN
  IF _caller IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Recipient is required' USING ERRCODE = '22023'; END IF;
  IF _user_id <> _caller AND NOT public.is_officer_over(_user_id) THEN
    RAISE EXCEPTION 'Insufficient privileges to create notifications for other users' USING ERRCODE = '42501';
  END IF;
  IF _title IS NULL OR char_length(btrim(_title)) = 0 OR char_length(_title) > 200 THEN
    RAISE EXCEPTION 'Notification title must be 1-200 characters' USING ERRCODE = '22023';
  END IF;
  IF _message IS NULL OR char_length(btrim(_message)) = 0 OR char_length(_message) > 2000 THEN
    RAISE EXCEPTION 'Notification message must be 1-2000 characters' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  VALUES (_user_id, _title, _message,
    CASE WHEN _type IN ('announcement', 'event', 'task', 'message', 'member', 'system') THEN _type ELSE 'system' END,
    CASE WHEN char_length(_link) <= 2048 AND (_link ~* '^https://' OR _link ~ '^/[^/]') THEN _link END, _caller)
  RETURNING id INTO _id;
  RETURN _id;
END $$;

-- Messaging predates chapters, so all of it belongs to the default chapter.
CREATE OR REPLACE FUNCTION public.can_access_channel(_channel_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.in_chapter(public.default_chapter_id()) AND EXISTS (
    SELECT 1 FROM public.channels c WHERE c.id = _channel_id AND (c.is_private = false OR c.created_by = auth.uid()
      OR EXISTS (SELECT 1 FROM public.channel_members cm WHERE cm.channel_id = c.id AND cm.user_id = auth.uid())))
$$;
CREATE OR REPLACE FUNCTION public.can_manage_channel(_channel_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.in_chapter(public.default_chapter_id()) AND (public.is_chapter_officer(public.default_chapter_id())
    OR EXISTS (SELECT 1 FROM public.channels c WHERE c.id = _channel_id AND c.created_by = auth.uid()))
$$;
CREATE OR REPLACE FUNCTION public.is_public_channel(_channel_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.in_chapter(public.default_chapter_id())
    AND EXISTS (SELECT 1 FROM public.channels c WHERE c.id = _channel_id AND c.is_private = false)
$$;
CREATE POLICY default_chapter_only ON public.channels AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.in_chapter(public.default_chapter_id()));
CREATE POLICY dms_select ON public.direct_messages FOR SELECT TO authenticated USING (auth.uid() IN (sender_id, recipient_id));
CREATE POLICY dms_insert ON public.direct_messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND public.shares_chapter_with(recipient_id));
CREATE POLICY dms_delete ON public.direct_messages FOR DELETE TO authenticated USING (sender_id = auth.uid());

-- Grants
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
      'default_chapter_id','in_chapter','is_chapter_officer','shares_chapter_with','is_officer_over','is_officer_over_folder',
      'in_event_chapter','is_event_officer','prevent_chapter_change','check_document_file_owner','get_member_directory',
      'get_active_member_count','create_announcement')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    IF f::text !~ '^(prevent_chapter_change|check_document_file_owner)' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
    END IF;
  END LOOP;
END $$;
