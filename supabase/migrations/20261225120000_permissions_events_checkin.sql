-- Permissions, committees, time zones, event details, secure check-in,
-- guests and the single attendance calculation. Retires messaging and payments.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.audit(_chapter_id uuid, _action text, _type text, _id text, _details jsonb DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$
  INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source, chapter_id)
  VALUES (auth.uid(), _action, _type, _id, _details, 'system', _chapter_id)
$$;

-- Active membership other than alumni.
CREATE FUNCTION public.is_current_member(_chapter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.in_chapter(_chapter_id) AND NOT public.has_chapter_role(auth.uid(), _chapter_id, 'alumni') $$;

-- ---------------------------------------------------------------------------
-- Permission overrides on top of role defaults
-- ---------------------------------------------------------------------------
CREATE TABLE public.member_permissions (
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  permission text NOT NULL CHECK (permission IN ('manage_events','manage_announcements','moderate_feed','manage_tasks',
    'manage_requirements','manage_documents','manage_members','view_analytics','use_tasks')),
  granted boolean NOT NULL,
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chapter_id, user_id, permission)
);
CREATE INDEX idx_member_permissions_user ON public.member_permissions(user_id);
ALTER TABLE public.member_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_permissions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.member_permissions TO authenticated;
CREATE POLICY member_permissions_select ON public.member_permissions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_chapter_role(auth.uid(), chapter_id, 'admin'));

CREATE FUNCTION public.member_has_permission(_user_id uuid, _chapter_id uuid, _permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT coalesce((
    SELECT m.role = 'admin' OR coalesce(p.granted,
      CASE m.role WHEN 'e_board' THEN true WHEN 'alumni' THEN false ELSE _permission = 'use_tasks' END)
    FROM public.chapter_memberships m JOIN public.chapters c ON c.id = m.chapter_id AND c.status = 'active'
    LEFT JOIN public.member_permissions p ON p.chapter_id = m.chapter_id AND p.user_id = m.user_id AND p.permission = _permission
    WHERE m.user_id = _user_id AND m.chapter_id = _chapter_id AND m.status = 'active'), false)
$$;
CREATE FUNCTION public.has_permission(_chapter_id uuid, _permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.member_has_permission(auth.uid(), _chapter_id, _permission) $$;

CREATE FUNCTION public.my_permissions(_chapter_id uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT coalesce(array_agg(p), '{}') FROM unnest(ARRAY['manage_events','manage_announcements','moderate_feed','manage_tasks',
    'manage_requirements','manage_documents','manage_members','view_analytics','use_tasks']) p
  WHERE public.has_permission(_chapter_id, p)
$$;

-- NULL clears the override and returns the member to their role's default.
CREATE FUNCTION public.set_member_permission(_chapter_id uuid, _user_id uuid, _permission text, _granted boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_chapter_role(auth.uid(), _chapter_id, 'admin') THEN
    RAISE EXCEPTION 'Only chapter admins can change permissions' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.chapter_memberships WHERE chapter_id = _chapter_id AND user_id = _user_id) THEN
    RAISE EXCEPTION 'Not a member of this chapter' USING ERRCODE = 'P0002';
  END IF;
  IF _granted IS NULL THEN
    DELETE FROM public.member_permissions WHERE chapter_id = _chapter_id AND user_id = _user_id AND permission = _permission;
  ELSE
    INSERT INTO public.member_permissions (chapter_id, user_id, permission, granted, granted_by)
    VALUES (_chapter_id, _user_id, _permission, _granted, auth.uid())
    ON CONFLICT (chapter_id, user_id, permission) DO UPDATE SET granted = excluded.granted, granted_by = excluded.granted_by, updated_at = now();
  END IF;
  PERFORM public.audit(_chapter_id, 'permission_changed', 'member', _user_id::text,
    jsonb_build_object('permission', _permission, 'granted', _granted));
END $$;

-- Leaving a chapter must not leave grants behind for a later return.
CREATE FUNCTION public.clear_member_access()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.member_permissions WHERE chapter_id = OLD.chapter_id AND user_id = OLD.user_id;
  DELETE FROM public.committee_members cm USING public.committees c
  WHERE c.id = cm.committee_id AND c.chapter_id = OLD.chapter_id AND cm.user_id = OLD.user_id;
  RETURN NULL;
END $$;

ALTER TABLE public.chapter_memberships ADD COLUMN title text CHECK (char_length(title) <= 80);
CREATE FUNCTION public.set_member_title(_chapter_id uuid, _user_id uuid, _title text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_permission(_chapter_id, 'manage_members') THEN
    RAISE EXCEPTION 'Not authorized to edit members' USING ERRCODE = '42501';
  END IF;
  UPDATE public.chapter_memberships SET title = nullif(btrim(_title), '') WHERE chapter_id = _chapter_id AND user_id = _user_id;
  PERFORM public.audit(_chapter_id, 'title_changed', 'member', _user_id::text, jsonb_build_object('title', nullif(btrim(_title), '')));
END $$;

-- ---------------------------------------------------------------------------
-- Committees
-- ---------------------------------------------------------------------------
CREATE TABLE public.committees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX committees_unique_name ON public.committees(chapter_id, lower(btrim(name)));
CREATE TABLE public.committee_members (
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  is_chair boolean NOT NULL DEFAULT false,
  PRIMARY KEY (committee_id, user_id)
);
CREATE INDEX idx_committee_members_user ON public.committee_members(user_id);
CREATE TRIGGER clear_member_access AFTER DELETE ON public.chapter_memberships
  FOR EACH ROW EXECUTE FUNCTION public.clear_member_access();
CREATE TRIGGER prevent_chapter_change BEFORE UPDATE ON public.committees FOR EACH ROW EXECUTE FUNCTION public.prevent_chapter_change();

INSERT INTO public.committees (chapter_id, name)
SELECT DISTINCT ON (chapter_id, lower(name)) chapter_id, name FROM (
  SELECT m.chapter_id, btrim(p.committee) AS name FROM public.profiles p JOIN public.chapter_memberships m ON m.user_id = p.user_id
  UNION ALL SELECT chapter_id, btrim(committee) FROM public.tasks) s
WHERE char_length(name) BETWEEN 1 AND 80;
INSERT INTO public.committee_members (committee_id, user_id, is_chair)
SELECT c.id, m.user_id, m.role = 'committee_chairman'
FROM public.profiles p JOIN public.chapter_memberships m ON m.user_id = p.user_id
JOIN public.committees c ON c.chapter_id = m.chapter_id AND lower(c.name) = lower(btrim(p.committee));

CREATE FUNCTION public.is_committee_chair(_committee_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.committee_members cm JOIN public.committees c ON c.id = cm.committee_id
    WHERE cm.committee_id = _committee_id AND cm.user_id = auth.uid() AND cm.is_chair AND public.in_chapter(c.chapter_id))
$$;
CREATE FUNCTION public.on_committee(_user_id uuid, _committee_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.committee_members cm JOIN public.committees c ON c.id = cm.committee_id
    WHERE cm.committee_id = _committee_id AND cm.user_id = _user_id AND public.is_chapter_member(_user_id, c.chapter_id))
$$;
CREATE FUNCTION public.committee_chapter(_committee_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT chapter_id FROM public.committees WHERE id = _committee_id $$;

ALTER TABLE public.committees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.committees, public.committee_members FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.committees, public.committee_members TO authenticated;
CREATE POLICY committees_select ON public.committees FOR SELECT TO authenticated USING (public.in_chapter(chapter_id));
CREATE POLICY committees_manage ON public.committees FOR ALL TO authenticated USING (public.has_permission(chapter_id, 'manage_members'));
CREATE POLICY committee_members_select ON public.committee_members FOR SELECT TO authenticated
  USING (public.in_chapter(public.committee_chapter(committee_id)));
CREATE POLICY committee_members_manage ON public.committee_members FOR ALL TO authenticated
  USING (public.has_permission(public.committee_chapter(committee_id), 'manage_members'))
  WITH CHECK (public.has_permission(public.committee_chapter(committee_id), 'manage_members')
    AND public.is_chapter_member(user_id, public.committee_chapter(committee_id)));
-- Chairs run their own roster but cannot appoint or remove chairs.
CREATE POLICY committee_members_chair ON public.committee_members FOR ALL TO authenticated
  USING (public.is_committee_chair(committee_id) AND NOT is_chair)
  WITH CHECK (public.is_committee_chair(committee_id) AND NOT is_chair
    AND public.is_chapter_member(user_id, public.committee_chapter(committee_id)));

CREATE FUNCTION public.audit_committee_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _r public.committee_members := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END; _c public.committees;
BEGIN
  SELECT * INTO _c FROM public.committees WHERE id = _r.committee_id;
  IF FOUND THEN PERFORM public.audit(_c.chapter_id, 'committee_member_' || lower(TG_OP), 'member', _r.user_id::text,
    jsonb_build_object('committee', _c.name, 'chair', _r.is_chair)); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER audit_committee_member AFTER INSERT OR UPDATE OR DELETE ON public.committee_members
  FOR EACH ROW EXECUTE FUNCTION public.audit_committee_member();

-- ---------------------------------------------------------------------------
-- Chapter profile and time zone
-- ---------------------------------------------------------------------------
ALTER TABLE public.chapters
  ADD COLUMN timezone text NOT NULL DEFAULT 'America/New_York',
  ADD COLUMN attendance_threshold integer NOT NULL DEFAULT 70 CHECK (attendance_threshold BETWEEN 0 AND 100),
  ADD COLUMN guest_retention_days integer NOT NULL DEFAULT 180 CHECK (guest_retention_days BETWEEN 1 AND 1095);
UPDATE public.chapters SET attendance_threshold = (settings->>'attendance_threshold_pct')::integer
WHERE (settings->>'attendance_threshold_pct')::integer BETWEEN 0 AND 100;
GRANT SELECT (timezone, attendance_threshold, guest_retention_days), UPDATE (timezone, attendance_threshold, guest_retention_days)
  ON public.chapters TO authenticated;
CREATE POLICY chapters_owner_select ON public.chapters FOR SELECT TO authenticated USING (public.is_platform_owner());
CREATE POLICY chapters_owner_update ON public.chapters FOR UPDATE TO authenticated USING (public.is_platform_owner());

CREATE FUNCTION public.check_timezone()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.timezone IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = NEW.timezone) THEN
    RAISE EXCEPTION 'Unknown time zone' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_timezone BEFORE INSERT OR UPDATE OF timezone ON public.chapters FOR EACH ROW EXECUTE FUNCTION public.check_timezone();

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
ALTER TABLE public.events
  ADD COLUMN timezone text,
  ADD COLUMN meeting_type text CHECK (meeting_type IN ('general','e_board','committee','special')),
  ADD COLUMN audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all','e_board','committee')),
  ADD COLUMN committee_id uuid REFERENCES public.committees(id) ON DELETE SET NULL,
  ADD COLUMN status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','cancelled')),
  ADD COLUMN attendance_required boolean NOT NULL DEFAULT false,
  ADD COLUMN flyer_path text CHECK (char_length(flyer_path) <= 500),
  ADD COLUMN cover_path text CHECK (char_length(cover_path) <= 500),
  ADD COLUMN guest_access text NOT NULL DEFAULT 'members' CHECK (guest_access IN ('members','invited','public')),
  ADD COLUMN guest_email text NOT NULL DEFAULT 'optional' CHECK (guest_email IN ('off','optional','required')),
  ADD COLUMN guest_organization text NOT NULL DEFAULT 'off' CHECK (guest_organization IN ('off','optional','required')),
  ADD COLUMN checkin_opens_at timestamptz,
  ADD COLUMN checkin_closes_at timestamptz,
  ADD COLUMN checkin_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN checkin_lat double precision CHECK (checkin_lat BETWEEN -90 AND 90),
  ADD COLUMN checkin_lng double precision CHECK (checkin_lng BETWEEN -180 AND 180),
  ADD COLUMN checkin_radius_m integer CHECK (checkin_radius_m BETWEEN 50 AND 5000),
  ADD COLUMN media_limit integer NOT NULL DEFAULT 100 CHECK (media_limit BETWEEN 0 AND 500),
  ADD CONSTRAINT events_checkin_window CHECK (checkin_closes_at IS NULL OR checkin_opens_at IS NULL OR checkin_closes_at > checkin_opens_at),
  ADD CONSTRAINT events_checkin_place CHECK (num_nonnulls(checkin_lat, checkin_lng, checkin_radius_m) IN (0, 3));
CREATE INDEX idx_events_chapter_start ON public.events(chapter_id, start_time);
CREATE TRIGGER check_timezone BEFORE INSERT OR UPDATE OF timezone ON public.events FOR EACH ROW EXECUTE FUNCTION public.check_timezone();

CREATE FUNCTION public.check_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.committee_id IS NOT NULL AND public.committee_chapter(NEW.committee_id) IS DISTINCT FROM NEW.chapter_id THEN
    RAISE EXCEPTION 'Committee belongs to another chapter' USING ERRCODE = '42501';
  END IF;
  IF NEW.audience = 'committee' AND NEW.committee_id IS NULL AND (TG_OP = 'INSERT' OR OLD.committee_id IS NULL) THEN
    RAISE EXCEPTION 'Choose a committee' USING ERRCODE = '22023';
  END IF;
  IF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'The event creator cannot change' USING ERRCODE = '42501';
  END IF;
  -- Only a file in this chapter's own folder can become readable through an event.
  IF (NEW.flyer_path IS NOT NULL AND split_part(NEW.flyer_path, '/', 1) <> NEW.chapter_id::text)
     OR (NEW.cover_path IS NOT NULL AND split_part(NEW.cover_path, '/', 1) <> NEW.chapter_id::text) THEN
    RAISE EXCEPTION 'Images must be uploaded to this chapter' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_event BEFORE INSERT OR UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.check_event();

CREATE FUNCTION public.can_manage_event(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.events e WHERE e.id = _event_id AND (
    public.has_permission(e.chapter_id, 'manage_events')
    OR (e.created_by = auth.uid() AND public.is_current_member(e.chapter_id))
    OR public.is_committee_chair(e.committee_id)))
$$;
-- Alumni see chapter-wide events, not E-Board or committee business.
CREATE OR REPLACE FUNCTION public.in_event_chapter(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.events e WHERE e.id = _event_id
    AND public.in_chapter(e.chapter_id) AND (e.audience = 'all' OR public.is_current_member(e.chapter_id)))
$$;
CREATE FUNCTION public.expected_at(_user_id uuid, _role public.app_role, _audience text, _committee_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT _role <> 'alumni' AND CASE _audience WHEN 'all' THEN true WHEN 'e_board' THEN _role IN ('admin','e_board')
    ELSE EXISTS (SELECT 1 FROM public.committee_members WHERE committee_id = _committee_id AND user_id = _user_id) END
$$;

DROP POLICY events_select ON public.events;
DROP POLICY events_insert ON public.events;
DROP POLICY events_update ON public.events;
DROP POLICY events_delete ON public.events;
CREATE POLICY events_select ON public.events FOR SELECT TO authenticated
  USING (public.in_chapter(chapter_id) AND (audience = 'all' OR public.is_current_member(chapter_id)));
CREATE POLICY events_insert ON public.events FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND (
  public.has_permission(chapter_id, 'manage_events') OR public.is_committee_chair(committee_id)
  OR public.has_chapter_role(auth.uid(), chapter_id, 'committee_chairman')));
CREATE POLICY events_update ON public.events FOR UPDATE TO authenticated USING (public.can_manage_event(id));
CREATE POLICY events_delete ON public.events FOR DELETE TO authenticated
  USING (public.has_permission(chapter_id, 'manage_events') OR (created_by = auth.uid() AND public.is_current_member(chapter_id)));

-- ---------------------------------------------------------------------------
-- Attendance: written only by the functions below
-- ---------------------------------------------------------------------------
ALTER TABLE public.attendance
  ADD COLUMN status text NOT NULL DEFAULT 'present' CHECK (status IN ('present','excused')),
  ADD COLUMN method text NOT NULL DEFAULT 'legacy' CHECK (method IN ('legacy','qr','manual')),
  ADD COLUMN recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN reason text CHECK (char_length(reason) <= 500);
CREATE INDEX idx_attendance_event ON public.attendance(event_id);
DROP POLICY attendance_select ON public.attendance;
DROP POLICY attendance_self_insert ON public.attendance;
DROP POLICY attendance_officers ON public.attendance;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.attendance FROM anon, authenticated;
CREATE POLICY attendance_select ON public.attendance FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.can_manage_event(event_id));

-- Tokens and tickets are random and stored only as hashes.
CREATE TABLE public.checkin_tokens (
  token_hash bytea PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('code','ticket')),
  issued_by uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX idx_checkin_tokens_expiry ON public.checkin_tokens(expires_at);
CREATE INDEX idx_checkin_tokens_event ON public.checkin_tokens(event_id);
CREATE TABLE public.checkin_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  client_key text NOT NULL,
  ok boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_checkin_attempts ON public.checkin_attempts(client_key, created_at);
CREATE TABLE public.event_guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120 AND name !~* '(https?://|www\.)'),
  email text CHECK (char_length(email) <= 254 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  organization text CHECK (char_length(organization) <= 160 AND organization !~* '(https?://|www\.)'),
  invited boolean NOT NULL DEFAULT false,
  checked_in_at timestamptz,
  method text CHECK (method IN ('qr','manual')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_guests_event ON public.event_guests(event_id);
CREATE INDEX idx_event_guests_chapter ON public.event_guests(chapter_id);
CREATE UNIQUE INDEX event_guests_email ON public.event_guests(event_id, lower(email)) WHERE email IS NOT NULL;
ALTER TABLE public.checkin_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkin_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_guests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checkin_tokens, public.checkin_attempts, public.event_guests FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.event_guests TO authenticated;
GRANT UPDATE (name, email, organization) ON public.event_guests TO authenticated;
CREATE POLICY event_guests_select ON public.event_guests FOR SELECT TO authenticated USING (public.can_manage_event(event_id));
CREATE POLICY event_guests_update ON public.event_guests FOR UPDATE TO authenticated USING (public.can_manage_event(event_id));
CREATE POLICY event_guests_delete ON public.event_guests FOR DELETE TO authenticated USING (public.can_manage_event(event_id));

CREATE FUNCTION public.audit_guest_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  -- Names stay out of the log so deleting a guest really removes them.
  IF auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.events WHERE id = OLD.event_id) THEN
    PERFORM public.audit(OLD.chapter_id, 'guest_' || lower(TG_OP), 'event_guests', OLD.id::text, jsonb_build_object('event_id', OLD.event_id));
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER audit_guest_change AFTER UPDATE OF name, email, organization OR DELETE ON public.event_guests
  FOR EACH ROW EXECUTE FUNCTION public.audit_guest_change();

CREATE FUNCTION public.checkin_opens(_e public.events) RETURNS timestamptz LANGUAGE sql IMMUTABLE
AS $$ SELECT coalesce(_e.checkin_opens_at, _e.start_time - interval '30 minutes') $$;
CREATE FUNCTION public.checkin_closes(_e public.events) RETURNS timestamptz LANGUAGE sql IMMUTABLE
AS $$ SELECT coalesce(_e.checkin_closes_at, coalesce(_e.end_time, _e.start_time + interval '2 hours') + interval '15 minutes') $$;
CREATE FUNCTION public.checkin_state(_e public.events) RETURNS text LANGUAGE sql STABLE SET search_path TO 'public'
AS $$
  SELECT CASE WHEN _e.status = 'cancelled' THEN 'cancelled' WHEN now() < public.checkin_opens(_e) THEN 'not_open'
    WHEN now() > public.checkin_closes(_e) THEN 'closed' WHEN _e.checkin_paused THEN 'paused' ELSE 'open' END
$$;

CREATE FUNCTION public.new_checkin_token(_event_id uuid, _kind text, _life interval)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _t text := replace(gen_random_uuid()::text, '-', '');
BEGIN
  INSERT INTO public.checkin_tokens (token_hash, event_id, kind, issued_by, expires_at)
  VALUES (sha256(convert_to(_t, 'UTF8')), _event_id, _kind, auth.uid(), now() + _life);
  RETURN _t;
END $$;

-- The organizer's screen asks for a fresh code about every 20 seconds.
CREATE FUNCTION public.issue_checkin_code(_event_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _e public.events; _state text;
BEGIN
  IF NOT public.can_manage_event(_event_id) THEN RAISE EXCEPTION 'Not authorized to run check-in' USING ERRCODE = '42501'; END IF;
  SELECT * INTO _e FROM public.events WHERE id = _event_id;
  _state := public.checkin_state(_e);
  DELETE FROM public.checkin_tokens WHERE expires_at < now() - interval '1 hour';
  RETURN jsonb_build_object('state', _state, 'opens_at', public.checkin_opens(_e), 'closes_at', public.checkin_closes(_e),
    'code', CASE WHEN _state = 'open' THEN public.new_checkin_token(_event_id, 'code', interval '45 seconds') END);
END $$;

-- The gateway sets cf-connecting-ip; a client cannot choose it.
CREATE FUNCTION public.checkin_client_key()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT coalesce('u:' || auth.uid()::text, 'ip:' || encode(sha256(convert_to(coalesce(
    nullif(current_setting('request.headers', true), '')::json->>'cf-connecting-ip', 'unknown'), 'UTF8')), 'hex'))
$$;

-- Swaps a scanned code for a single-use ticket, so signing in or filling in
-- the guest form is not a race against the next rotation.
CREATE FUNCTION public.open_checkin(_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _key text := public.checkin_client_key(); _e public.events; _state text;
BEGIN
  DELETE FROM public.checkin_attempts WHERE created_at < now() - interval '1 day';
  IF (SELECT count(*) FROM public.checkin_attempts WHERE client_key = _key AND NOT ok AND created_at > now() - interval '10 minutes') >= 20 THEN
    RETURN jsonb_build_object('status', 'rate_limited');
  END IF;
  SELECT e.* INTO _e FROM public.checkin_tokens t JOIN public.events e ON e.id = t.event_id
  WHERE t.token_hash = sha256(convert_to(coalesce(_code, ''), 'UTF8')) AND t.kind = 'code' AND t.expires_at > now();
  INSERT INTO public.checkin_attempts (client_key, ok) VALUES (_key, FOUND);
  IF _e.id IS NULL THEN RETURN jsonb_build_object('status', 'expired'); END IF;
  _state := public.checkin_state(_e);
  IF _state <> 'open' THEN RETURN jsonb_build_object('status', _state); END IF;
  RETURN jsonb_build_object('status', 'ok', 'ticket', public.new_checkin_token(_e.id, 'ticket', interval '10 minutes'),
    'title', _e.title, 'chapter', (SELECT name FROM public.chapters WHERE id = _e.chapter_id),
    'member', public.in_event_chapter(_e.id), 'guest_access', _e.guest_access, 'guest_email', CASE WHEN _e.guest_access = 'invited' THEN 'required' ELSE _e.guest_email END,
    'guest_organization', _e.guest_organization, 'needs_location', _e.checkin_lat IS NOT NULL,
    'retention_days', (SELECT guest_retention_days FROM public.chapters WHERE id = _e.chapter_id));
END $$;

CREATE FUNCTION public.near_event(_e public.events, _lat double precision, _lng double precision)
RETURNS text LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE WHEN _e.checkin_lat IS NULL THEN 'ok' WHEN _lat IS NULL OR _lng IS NULL THEN 'location_required'
    WHEN 12742000 * asin(sqrt(least(1, power(sin(radians(_lat - _e.checkin_lat) / 2), 2)
      + cos(radians(_e.checkin_lat)) * cos(radians(_lat)) * power(sin(radians(_lng - _e.checkin_lng) / 2), 2)))) <= _e.checkin_radius_m
      THEN 'ok' ELSE 'too_far' END
$$;

CREATE FUNCTION public.check_in(_ticket text, _lat double precision DEFAULT NULL, _lng double precision DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _t public.checkin_tokens; _e public.events; _state text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  SELECT * INTO _t FROM public.checkin_tokens WHERE token_hash = sha256(convert_to(coalesce(_ticket, ''), 'UTF8')) AND kind = 'ticket' FOR UPDATE;
  IF NOT FOUND OR _t.used_at IS NOT NULL OR _t.expires_at < now() THEN RETURN jsonb_build_object('status', 'expired'); END IF;
  -- A ticket opened while signed in belongs to that account.
  IF _t.issued_by IS NOT NULL AND _t.issued_by <> auth.uid() THEN RETURN jsonb_build_object('status', 'expired'); END IF;
  SELECT * INTO _e FROM public.events WHERE id = _t.event_id;
  _state := public.checkin_state(_e);
  IF _state <> 'open' THEN RETURN jsonb_build_object('status', _state); END IF;
  IF NOT public.in_event_chapter(_e.id) THEN RETURN jsonb_build_object('status', 'not_member'); END IF;
  _state := public.near_event(_e, _lat, _lng);
  IF _state <> 'ok' THEN RETURN jsonb_build_object('status', _state); END IF;
  INSERT INTO public.attendance (user_id, event_id, status, method) VALUES (auth.uid(), _e.id, 'present', 'qr')
  ON CONFLICT (user_id, event_id) DO UPDATE SET status = 'present', method = 'qr', checked_in_at = now(), reason = NULL, recorded_by = NULL
    WHERE attendance.status = 'excused';
  _state := CASE WHEN FOUND THEN 'checked_in' ELSE 'already' END;
  UPDATE public.checkin_tokens SET used_at = now() WHERE token_hash = _t.token_hash;
  RETURN jsonb_build_object('status', _state, 'title', _e.title, 'event_id', _e.id);
END $$;

CREATE FUNCTION public.purge_old_guests()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$
  DELETE FROM public.event_guests g USING public.events e, public.chapters c
  WHERE e.id = g.event_id AND c.id = g.chapter_id AND coalesce(e.end_time, e.start_time) < now() - make_interval(days => c.guest_retention_days)
$$;

CREATE FUNCTION public.guest_check_in(_ticket text, _name text, _email text DEFAULT NULL, _organization text DEFAULT NULL,
  _lat double precision DEFAULT NULL, _lng double precision DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _t public.checkin_tokens; _e public.events; _state text; _g public.event_guests;
  _mail text := lower(nullif(btrim(_email), '')); _org text := nullif(btrim(_organization), ''); _nm text := btrim(coalesce(_name, ''));
BEGIN
  SELECT * INTO _t FROM public.checkin_tokens WHERE token_hash = sha256(convert_to(coalesce(_ticket, ''), 'UTF8')) AND kind = 'ticket' FOR UPDATE;
  IF NOT FOUND OR _t.used_at IS NOT NULL OR _t.expires_at < now() THEN RETURN jsonb_build_object('status', 'expired'); END IF;
  SELECT * INTO _e FROM public.events WHERE id = _t.event_id;
  _state := public.checkin_state(_e);
  IF _state <> 'open' THEN RETURN jsonb_build_object('status', _state); END IF;
  IF _e.guest_access = 'members' THEN RETURN jsonb_build_object('status', 'members_only'); END IF;
  _state := public.near_event(_e, _lat, _lng);
  IF _state <> 'ok' THEN RETURN jsonb_build_object('status', _state); END IF;
  IF _e.guest_email = 'off' AND _e.guest_access <> 'invited' THEN _mail := NULL; END IF;
  IF _e.guest_organization = 'off' THEN _org := NULL; END IF;
  IF char_length(_nm) NOT BETWEEN 2 AND 120 OR _nm ~* '(https?://|www\.)' THEN RETURN jsonb_build_object('status', 'invalid_name'); END IF;
  IF (_mail IS NULL AND (_e.guest_email = 'required' OR _e.guest_access = 'invited'))
     OR _mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR char_length(_mail) > 254 THEN RETURN jsonb_build_object('status', 'invalid_email'); END IF;
  IF (_org IS NULL AND _e.guest_organization = 'required') OR char_length(_org) > 160 OR _org ~* '(https?://|www\.)' THEN
    RETURN jsonb_build_object('status', 'invalid_organization');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('guests:' || _e.id::text));
  IF (SELECT count(*) FROM public.event_guests WHERE event_id = _e.id AND method = 'qr' AND checked_in_at > now() - interval '1 minute') >= 60 THEN
    RETURN jsonb_build_object('status', 'rate_limited');
  END IF;
  SELECT * INTO _g FROM public.event_guests WHERE event_id = _e.id AND (
    (_mail IS NOT NULL AND lower(email) = _mail) OR (_mail IS NULL AND email IS NULL AND lower(btrim(name)) = lower(_nm)
      AND lower(coalesce(organization, '')) = lower(coalesce(_org, '')))) LIMIT 1;
  IF FOUND AND _g.checked_in_at IS NOT NULL THEN
    UPDATE public.checkin_tokens SET used_at = now() WHERE token_hash = _t.token_hash;
    RETURN jsonb_build_object('status', 'already', 'title', _e.title);
  END IF;
  IF _e.guest_access = 'invited' AND NOT coalesce(_g.invited, false) THEN RETURN jsonb_build_object('status', 'not_invited'); END IF;
  IF _g.id IS NOT NULL THEN
    UPDATE public.event_guests SET checked_in_at = now(), method = 'qr', organization = coalesce(_org, organization) WHERE id = _g.id;
  ELSE
    INSERT INTO public.event_guests (event_id, chapter_id, name, email, organization, checked_in_at, method)
    VALUES (_e.id, _e.chapter_id, _nm, _mail, _org, now(), 'qr');
  END IF;
  UPDATE public.checkin_tokens SET used_at = now() WHERE token_hash = _t.token_hash;
  RETURN jsonb_build_object('status', 'checked_in', 'title', _e.title);
END $$;

-- Organizer entry: an invitation, or a guest who is already at the door.
CREATE FUNCTION public.add_event_guest(_event_id uuid, _name text, _email text DEFAULT NULL, _organization text DEFAULT NULL, _checked_in boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _id uuid; _mail text := lower(nullif(btrim(_email), ''));
BEGIN
  IF NOT public.can_manage_event(_event_id) THEN RAISE EXCEPTION 'Not authorized to manage guests' USING ERRCODE = '42501'; END IF;
  IF NOT _checked_in AND _mail IS NULL THEN RAISE EXCEPTION 'Invited guests need an email' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.event_guests (event_id, chapter_id, name, email, organization, invited, checked_in_at, method)
  SELECT e.id, e.chapter_id, btrim(_name), _mail, nullif(btrim(_organization), ''), NOT _checked_in,
    CASE WHEN _checked_in THEN now() END, CASE WHEN _checked_in THEN 'manual' END
  FROM public.events e WHERE e.id = _event_id
  ON CONFLICT (event_id, lower(email)) WHERE email IS NOT NULL
    DO UPDATE SET checked_in_at = coalesce(event_guests.checked_in_at, excluded.checked_in_at),
      method = coalesce(event_guests.method, excluded.method), invited = event_guests.invited OR excluded.invited
  RETURNING id INTO _id;
  PERFORM public.audit((SELECT chapter_id FROM public.events WHERE id = _event_id), 'guest_added', 'event_guests', _id::text,
    jsonb_build_object('event_id', _event_id, 'checked_in', _checked_in));
  RETURN _id;
END $$;

CREATE FUNCTION public.set_attendance(_event_id uuid, _user_id uuid, _status text, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _chapter uuid; _before text;
BEGIN
  IF NOT public.can_manage_event(_event_id) THEN RAISE EXCEPTION 'Not authorized to correct attendance' USING ERRCODE = '42501'; END IF;
  IF _status NOT IN ('present','excused','absent') THEN RAISE EXCEPTION 'Unknown status' USING ERRCODE = '22023'; END IF;
  IF char_length(btrim(coalesce(_reason, ''))) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Enter a reason' USING ERRCODE = '22023'; END IF;
  SELECT chapter_id INTO _chapter FROM public.events WHERE id = _event_id;
  IF NOT public.is_chapter_member(_user_id, _chapter) THEN RAISE EXCEPTION 'Not a member of this chapter' USING ERRCODE = '42501'; END IF;
  SELECT status INTO _before FROM public.attendance WHERE event_id = _event_id AND user_id = _user_id;
  IF _status = 'absent' THEN
    DELETE FROM public.attendance WHERE event_id = _event_id AND user_id = _user_id;
  ELSE
    INSERT INTO public.attendance (user_id, event_id, status, method, recorded_by, reason)
    VALUES (_user_id, _event_id, _status, 'manual', auth.uid(), btrim(_reason))
    ON CONFLICT (user_id, event_id) DO UPDATE SET status = excluded.status, method = 'manual', recorded_by = excluded.recorded_by, reason = excluded.reason;
  END IF;
  PERFORM public.audit(_chapter, 'attendance_corrected', 'attendance', _user_id::text,
    jsonb_build_object('event_id', _event_id, 'from', coalesce(_before, 'absent'), 'to', _status, 'reason', btrim(_reason)));
END $$;

CREATE FUNCTION public.event_roster(_event_id uuid)
RETURNS TABLE (user_id uuid, full_name text, avatar_url text, expected boolean, status text, method text, checked_in_at timestamptz, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.can_manage_event(_event_id) THEN RAISE EXCEPTION 'Not authorized to view attendance' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT m.user_id, coalesce(p.full_name, 'Member'), p.avatar_url,
    e.attendance_required AND m.joined_at <= e.start_time AND public.expected_at(m.user_id, m.role, e.audience, e.committee_id),
    coalesce(a.status, 'absent'), a.method, a.checked_in_at, a.reason
  FROM public.events e JOIN public.chapter_memberships m ON m.chapter_id = e.chapter_id AND m.status = 'active'
  LEFT JOIN public.profiles p ON p.user_id = m.user_id
  LEFT JOIN public.attendance a ON a.event_id = e.id AND a.user_id = m.user_id
  WHERE e.id = _event_id AND (m.role <> 'alumni' OR a.id IS NOT NULL)
  ORDER BY 2;
END $$;

-- ---------------------------------------------------------------------------
-- The one attendance calculation. Everything else reads from here.
-- One row per member per event they were expected at: held, not cancelled,
-- attendance required, member in the audience and already joined.
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.attendance_facts(_chapter_id uuid, _from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL)
RETURNS TABLE (user_id uuid, event_id uuid, attended boolean, excused boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT m.user_id, e.id, coalesce(a.status = 'present', false), coalesce(a.status = 'excused', false)
  FROM public.events e JOIN public.chapter_memberships m ON m.chapter_id = e.chapter_id AND m.status = 'active' AND m.joined_at <= e.start_time
  LEFT JOIN public.attendance a ON a.event_id = e.id AND a.user_id = m.user_id
  WHERE e.chapter_id = _chapter_id AND e.attendance_required AND e.status = 'scheduled' AND coalesce(e.end_time, e.start_time) < now()
    AND (_from IS NULL OR e.start_time >= _from) AND (_to IS NULL OR e.start_time < _to)
    AND public.expected_at(m.user_id, m.role, e.audience, e.committee_id)
$$;

-- rate is NULL when nothing counted yet, never 0% or 100%.
CREATE FUNCTION public.attendance_report(_chapter_id uuid, _from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL)
RETURNS TABLE (user_id uuid, eligible integer, attended integer, excused integer, rate numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT m.user_id, count(f.event_id)::integer, count(*) FILTER (WHERE f.attended)::integer, count(*) FILTER (WHERE f.excused)::integer,
    round(100.0 * count(*) FILTER (WHERE f.attended) / nullif(count(*) FILTER (WHERE NOT f.excused), 0), 1)
  FROM public.chapter_memberships m
  LEFT JOIN public.attendance_facts(_chapter_id, _from, _to) f ON f.user_id = m.user_id
  WHERE m.chapter_id = _chapter_id AND m.status = 'active' AND m.role <> 'alumni'
    AND public.in_chapter(_chapter_id) AND (m.user_id = auth.uid() OR public.has_permission(_chapter_id, 'view_analytics'))
  GROUP BY m.user_id
$$;

-- ---------------------------------------------------------------------------
-- Retired features. Rows are kept; clients lose all access.
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text; p record;
BEGIN
  FOREACH t IN ARRAY ARRAY['channels','channel_members','messages','direct_messages','payments'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', t);
    END IF;
  END LOOP;
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
    AND (coalesce(qual, '') || coalesce(with_check, '')) LIKE '%chat-attachments%' LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', p.policyname);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- Grants. Only the three check-in entry points are open to signed-out visitors
-- where a guest needs them.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  f regprocedure;
  internal constant text[] := ARRAY['audit','clear_member_access','audit_committee_member','check_timezone','check_event',
    'audit_guest_change','new_checkin_token','checkin_client_key','near_event','purge_old_guests','attendance_facts','expected_at',
    'member_has_permission','checkin_opens','checkin_closes','checkin_state'];
  client constant text[] := ARRAY['is_current_member','has_permission','my_permissions','set_member_permission','set_member_title',
    'is_committee_chair','on_committee','committee_chapter','can_manage_event','in_event_chapter','issue_checkin_code','check_in',
    'add_event_guest','set_attendance','event_roster','attendance_report','open_checkin','guest_check_in'];
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (internal || client) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (client) LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
  GRANT EXECUTE ON FUNCTION public.open_checkin(text) TO anon;
  GRANT EXECUTE ON FUNCTION public.guest_check_in(text, text, text, text, double precision, double precision) TO anon;
END $$;
