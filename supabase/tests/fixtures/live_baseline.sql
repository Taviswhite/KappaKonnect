-- Snapshot of the relevant part of the LIVE schema of project tlvtqddkoqljabjvythl
-- as inspected read-only on 2026-10-25 (tables, functions, grants and RLS
-- policies exactly as reported by pg_catalog). The test harness applies this
-- first and then every new migration on top, so tests exercise migrations
-- against the real starting state rather than against the repo's
-- untimestamped history. Update this file whenever the live schema changes.

CREATE TYPE public.app_role AS ENUM ('admin', 'e_board', 'committee_chairman', 'member', 'alumni');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  phone_public boolean NOT NULL DEFAULT false,
  avatar_url text,
  committee text,
  crossing_year integer,
  chapter text,
  line_order integer,
  graduation_year integer,
  linkedin_url text,
  bio text,
  line_name text,
  current_company text,
  current_position text,
  industry text,
  location text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'member',
  UNIQUE (user_id, role)
);

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  location text,
  start_time timestamptz NOT NULL,
  end_time timestamptz,
  event_type text DEFAULT 'meeting',
  meeting_link text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  assigned_to uuid REFERENCES auth.users(id),
  due_date timestamptz,
  status text DEFAULT 'todo' CHECK (status = ANY (ARRAY['todo', 'in_progress', 'completed'])),
  priority text DEFAULT 'medium' CHECK (priority = ANY (ARRAY['low', 'medium', 'high'])),
  committee text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'going' CHECK (status = ANY (ARRAY['going', 'maybe', 'not_going'])),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, event_id)
);

CREATE TABLE public.channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  is_private boolean DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.channel_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz,
  UNIQUE (channel_id, user_id)
);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE public.direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  content text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  type text DEFAULT 'announcement' CHECK (type = ANY (ARRAY['announcement', 'event', 'task', 'message', 'member', 'system'])),
  link text,
  read boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, endpoint)
);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.push_subscriptions TO anon, authenticated, service_role;
CREATE POLICY "Users can manage own push subscriptions" ON public.push_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.document_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  file_type text NOT NULL DEFAULT 'PDF',
  file_size text,
  file_url text,
  folder_id uuid REFERENCES public.document_folders(id) ON DELETE SET NULL,
  requires_signature boolean DEFAULT false,
  total_signers integer DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  visibility text DEFAULT 'private' CHECK (visibility = ANY (ARRAY['public', 'private', 'shared'])),
  shared_with uuid[] DEFAULT ARRAY[]::uuid[],
  shared_with_roles text[] DEFAULT ARRAY[]::text[]
);

-- Tables added to this snapshot on 2026-12-25 (columns as live before chapters).
CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, event_id)
);
CREATE TABLE public.alumni (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text,
  graduation_year integer NOT NULL,
  degree text, current_company text, current_position text, location text, linkedin_url text, avatar_url text, industry text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  line_label text, crossing_year integer, chapter text, line_order integer, line_name text,
  phone text, bio text, phone_public boolean DEFAULT false,
  is_featured boolean DEFAULT false
);
CREATE TABLE public.chapter_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_name text,
  charter_year integer,
  semester text,
  attendance_threshold_pct integer DEFAULT 70,
  dues_amount_cents integer,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.document_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  signed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_signatures ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  action_type text NOT NULL,
  target_type text,
  target_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.login_attempt_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier_hash text NOT NULL,
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_attempt_audit ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Functions (live definitions)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$function$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_message_sender_user_ids()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.user_id IS NULL AND NEW.sender_id IS NOT NULL THEN
    NEW.user_id := NEW.sender_id;
  ELSIF NEW.sender_id IS NULL AND NEW.user_id IS NOT NULL THEN
    NEW.sender_id := NEW.user_id;
  ELSIF NEW.user_id IS DISTINCT FROM NEW.sender_id THEN
    NEW.sender_id := NEW.user_id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.check_task_assignment_permission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.assigned_to IS NOT NULL THEN
    IF NOT (
      public.has_role(auth.uid(), 'admin'::public.app_role) OR
      public.has_role(auth.uid(), 'e_board'::public.app_role) OR
      public.has_role(auth.uid(), 'committee_chairman'::public.app_role)
    ) THEN
      RAISE EXCEPTION 'Only E-Board, admins, and committee chairmen can assign tasks to members';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
    NEW.email
  );
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'member');
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_announcement(_title text, _message text, _link text DEFAULT NULL::text, _created_by uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _caller uuid := auth.uid();
    _user_id uuid;
    _safe_link text;
BEGIN
    IF _caller IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF NOT (
        public.has_role(_caller, 'admin'::public.app_role)
        OR public.has_role(_caller, 'e_board'::public.app_role)
    ) THEN
        RAISE EXCEPTION 'Only E-Board and admins can create announcements';
    END IF;

    IF _link IS NULL OR btrim(_link) = '' THEN
        _safe_link := NULL;
    ELSIF _link ~* '^https://' OR _link ~ '^/' THEN
        _safe_link := _link;
    ELSE
        RAISE EXCEPTION 'Invalid announcement link scheme';
    END IF;

    FOR _user_id IN SELECT id FROM auth.users
    LOOP
        INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
        VALUES (_user_id, _title, _message, 'announcement', _safe_link, _caller);
    END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_notification(_user_id uuid, _title text, _message text, _type text DEFAULT 'system'::text, _link text DEFAULT NULL::text, _created_by uuid DEFAULT NULL::uuid)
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
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF _user_id IS DISTINCT FROM _caller
       AND NOT (
         public.has_role(_caller, 'admin'::public.app_role)
         OR public.has_role(_caller, 'e_board'::public.app_role)
       ) THEN
        RAISE EXCEPTION 'Insufficient privileges to create notifications for other users';
    END IF;

    _safe_type := COALESCE(_type, 'system');
    IF _safe_type NOT IN ('announcement', 'event', 'task', 'message', 'member', 'system') THEN
        _safe_type := 'system';
    END IF;

    IF _link IS NULL OR btrim(_link) = '' THEN
        _safe_link := NULL;
    ELSIF _link ~* '^https://' OR _link ~ '^/' THEN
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

CREATE OR REPLACE FUNCTION public.resolve_login_email(_identifier text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _email text;
    _clean text;
BEGIN
    IF current_setting('role', true) IS DISTINCT FROM 'service_role'
       AND COALESCE(auth.role(), '') IS DISTINCT FROM 'service_role' THEN
      PERFORM pg_sleep(0.05);
      RETURN NULL;
    END IF;

    IF _identifier IS NULL OR btrim(_identifier) = '' THEN
        RETURN NULL;
    END IF;

    IF position('@' in _identifier) > 0 THEN
        RETURN lower(btrim(_identifier));
    END IF;

    _clean := regexp_replace(_identifier, '[^0-9]', '', 'g');

    IF length(_clean) >= 10 THEN
        SELECT p.email INTO _email
        FROM public.profiles p
        WHERE regexp_replace(COALESCE(p.phone, ''), '[^0-9]', '', 'g') = _clean
           OR right(regexp_replace(COALESCE(p.phone, ''), '[^0-9]', '', 'g'), 10)
              = right(_clean, 10)
        LIMIT 1;
        IF _email IS NOT NULL THEN
            RETURN _email;
        END IF;
    END IF;

    SELECT p.email INTO _email
    FROM public.profiles p
    WHERE lower(p.full_name) = lower(btrim(_identifier))
    LIMIT 1;

    RETURN _email;
END;
$function$;

-- Live EXECUTE grants
REVOKE EXECUTE ON FUNCTION public.create_announcement(text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_announcement(text, text, text, uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, text, uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.resolve_login_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.check_task_assignment_permission() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

-- Triggers
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
CREATE TRIGGER update_events_updated_at BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER check_task_assignment_on_insert BEFORE INSERT ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.check_task_assignment_permission();
CREATE TRIGGER check_task_assignment_on_update BEFORE UPDATE ON public.tasks FOR EACH ROW WHEN ((new.assigned_to IS DISTINCT FROM old.assigned_to)) EXECUTE FUNCTION public.check_task_assignment_permission();
CREATE TRIGGER update_channels_updated_at BEFORE UPDATE ON public.channels FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER sync_message_sender_user_ids BEFORE INSERT OR UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.sync_message_sender_user_ids();
CREATE TRIGGER update_messages_updated_at BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_documents_updated_at BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- RLS policies (live)
-- ---------------------------------------------------------------------------

CREATE POLICY "Users can view own profile or limited fields via admins" ON public.profiles FOR SELECT TO authenticated
  USING ((user_id = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role));
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Authenticated users can view roles" ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can delete events" ON public.events FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR (created_by = auth.uid()));
CREATE POLICY "E-Board and admins can create events" ON public.events FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role) OR has_role(auth.uid(), 'committee_chairman'::app_role));
CREATE POLICY "E-Board and admins can update events" ON public.events FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role) OR (created_by = auth.uid()));
CREATE POLICY "Members can view events" ON public.events FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can create tasks" ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated users can view tasks" ON public.tasks FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);
CREATE POLICY "Users can update assigned tasks" ON public.tasks FOR UPDATE TO authenticated
  USING ((assigned_to = auth.uid()) OR (created_by = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role))
  WITH CHECK ((assigned_to = auth.uid()) OR (created_by = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role));

CREATE POLICY "Authenticated users can view RSVPs" ON public.rsvps FOR SELECT
  USING (auth.uid() IS NOT NULL);
CREATE POLICY "Users can create own RSVP" ON public.rsvps FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can manage their own RSVPs" ON public.rsvps FOR ALL TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users can update own RSVP" ON public.rsvps FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can delete channels" ON public.channels FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Authenticated users can create channels" ON public.channels FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Channel creators can update their channels" ON public.channels FOR UPDATE TO authenticated
  USING (created_by = auth.uid());
CREATE POLICY "E-Board and admins can create channels" ON public.channels FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role));
CREATE POLICY "E-Board and admins can update channels" ON public.channels FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role) OR (created_by = auth.uid()));
CREATE POLICY "Users can view accessible channels" ON public.channels FOR SELECT TO authenticated
  USING ((is_private = false) OR (created_by = auth.uid()) OR (EXISTS (SELECT 1 FROM channel_members cm WHERE ((cm.channel_id = channels.id) AND (cm.user_id = auth.uid())))));

CREATE POLICY "Users can join channels" ON public.channel_members FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can view channel members" ON public.channel_members FOR SELECT
  USING (EXISTS (SELECT 1 FROM channels WHERE ((channels.id = channel_members.channel_id) AND ((channels.is_private = false) OR (channels.created_by = auth.uid())))));

CREATE POLICY "Authenticated users can send messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = COALESCE(user_id, sender_id));
CREATE POLICY "Users can delete their own messages" ON public.messages FOR DELETE TO authenticated
  USING ((auth.uid() = COALESCE(user_id, sender_id)) OR has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can update their own messages" ON public.messages FOR UPDATE TO authenticated
  USING (auth.uid() = COALESCE(user_id, sender_id));
CREATE POLICY "Users can view messages in accessible channels" ON public.messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM channels c WHERE ((c.id = messages.channel_id) AND ((c.is_private = false) OR (c.created_by = auth.uid()) OR (EXISTS (SELECT 1 FROM channel_members cm WHERE ((cm.channel_id = c.id) AND (cm.user_id = auth.uid()))))))));

CREATE POLICY "Users can delete their sent DMs" ON public.direct_messages FOR DELETE
  USING (auth.uid() = sender_id);
CREATE POLICY "Users can send DMs" ON public.direct_messages FOR INSERT
  WITH CHECK (auth.uid() = sender_id);
CREATE POLICY "Users can view their own DMs" ON public.direct_messages FOR SELECT
  USING ((auth.uid() = sender_id) OR (auth.uid() = recipient_id));

CREATE POLICY "E-Board and admins can create notifications" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role));
CREATE POLICY "Users can delete own notifications" ON public.notifications FOR DELETE TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can view own notifications" ON public.notifications FOR SELECT TO authenticated
  USING ((user_id = auth.uid()) OR (user_id IS NULL));

CREATE POLICY "Authenticated users can create folders" ON public.document_folders FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated users can view folders" ON public.document_folders FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can delete documents" ON public.documents FOR DELETE
  USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "E-Board and admins can update documents" ON public.documents FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role) OR (created_by = auth.uid()));
CREATE POLICY "E-Board can delete documents" ON public.documents FOR DELETE
  USING (has_role(auth.uid(), 'e_board'::app_role));
CREATE POLICY "Users can create documents" ON public.documents FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() IS NOT NULL) AND (created_by = auth.uid()) AND (((visibility = 'public'::text) AND (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role))) OR (COALESCE(visibility, 'private'::text) = ANY (ARRAY['private'::text, 'shared'::text]))));
CREATE POLICY "Users can delete documents" ON public.documents FOR DELETE TO authenticated
  USING ((created_by = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can delete own documents" ON public.documents FOR DELETE
  USING (created_by = auth.uid());
CREATE POLICY "Users can update documents" ON public.documents FOR UPDATE TO authenticated
  USING ((created_by = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role));
CREATE POLICY "Users can view visible documents" ON public.documents FOR SELECT TO authenticated
  USING ((visibility = 'public'::text) OR (created_by = auth.uid()) OR ((visibility = 'shared'::text) AND (COALESCE(shared_with_roles, ARRAY[]::text[]) && COALESCE((SELECT array_agg((user_roles.role)::text) AS array_agg FROM user_roles WHERE (user_roles.user_id = auth.uid())), ARRAY[]::text[]))) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role));

CREATE POLICY "Admins and e_board can read audit_log" ON public.audit_log FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role));
CREATE POLICY "Authenticated users can insert own audit_log" ON public.audit_log FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Storage (live)
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true), ('documents', 'documents', false);

CREATE POLICY "Authenticated can view authorized documents" ON storage.objects FOR SELECT TO authenticated
  USING ((bucket_id = 'documents'::text) AND (auth.uid() IS NOT NULL) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role) OR (EXISTS (SELECT 1 FROM documents d WHERE (((d.file_url ~~ (('%'::text || d.name) || '%'::text)) OR (d.file_url = d.name) OR (d.file_url ~~ ('%/'::text || d.name))) AND ((d.created_by = auth.uid()) OR (d.visibility = 'public'::text) OR ((d.visibility = 'shared'::text) AND (COALESCE(d.shared_with_roles, ARRAY[]::text[]) && COALESCE((SELECT array_agg((user_roles.role)::text) AS array_agg FROM user_roles WHERE (user_roles.user_id = auth.uid())), ARRAY[]::text[]))) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role)))))));
CREATE POLICY "Users can delete own documents" ON storage.objects FOR DELETE TO authenticated
  USING ((bucket_id = 'documents'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role)));
CREATE POLICY "Users can update own documents" ON storage.objects FOR UPDATE TO authenticated
  USING ((bucket_id = 'documents'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'e_board'::app_role)));
CREATE POLICY "Users can upload documents" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK ((bucket_id = 'documents'::text) AND (auth.uid() IS NOT NULL) AND ((storage.foldername(name))[1] = (auth.uid())::text));
CREATE POLICY "Public can view avatars" ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars'::text);
CREATE POLICY "Users can upload their own avatar" ON storage.objects FOR INSERT
  WITH CHECK ((bucket_id = 'avatars'::text) AND ((auth.uid())::text = (storage.foldername(name))[1]));
CREATE POLICY "Users can update their own avatar" ON storage.objects FOR UPDATE
  USING ((bucket_id = 'avatars'::text) AND ((auth.uid())::text = (storage.foldername(name))[1]));
CREATE POLICY "Users can delete their own avatar" ON storage.objects FOR DELETE
  USING ((bucket_id = 'avatars'::text) AND ((auth.uid())::text = (storage.foldername(name))[1]));
