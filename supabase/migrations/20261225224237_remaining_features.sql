-- Objectives from finished tasks and events run, several organizers per event,
-- opt-in email sharing and mentoring, and notices people were missing.

-- Rewrites one passage of a function and keeps the rest exactly as it is.
CREATE FUNCTION pg_temp.revise(_fn text, _was text, _now text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE _old text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO STRICT _old FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = _fn;
  IF position(_was IN _old) = 0 THEN RAISE EXCEPTION 'Nothing to change in %: %', _fn, _was; END IF;
  EXECUTE replace(_old, _was, _now);
END $$;

-- ---------------------------------------------------------------------------
-- Organizers
-- ---------------------------------------------------------------------------
CREATE TABLE public.event_organizers (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, user_id)
);
CREATE INDEX idx_event_organizers_user ON public.event_organizers(user_id);
SELECT pg_temp.revise('can_manage_event', 'OR public.is_committee_chair(e.committee_id)',
  'OR public.is_committee_chair(e.committee_id)
    OR (public.is_current_member(e.chapter_id) AND EXISTS (SELECT 1 FROM public.event_organizers o WHERE o.event_id = e.id AND o.user_id = auth.uid()))');
ALTER TABLE public.event_organizers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_organizers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.event_organizers TO authenticated;
CREATE POLICY event_organizers_select ON public.event_organizers FOR SELECT TO authenticated USING (public.in_event_chapter(event_id));
CREATE POLICY event_organizers_insert ON public.event_organizers FOR INSERT TO authenticated WITH CHECK (public.can_manage_event(event_id)
  AND EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND public.is_chapter_member(user_id, e.chapter_id)));
CREATE POLICY event_organizers_delete ON public.event_organizers FOR DELETE TO authenticated USING (public.can_manage_event(event_id));

-- ---------------------------------------------------------------------------
-- Objectives
-- ---------------------------------------------------------------------------
ALTER TABLE public.requirements DROP CONSTRAINT requirements_kind_check;
ALTER TABLE public.requirements ADD CONSTRAINT requirements_kind_check CHECK (kind IN ('events','attendance','document','manual','tasks','hosted'));
-- Only tasks given by someone else count, so nobody can finish an objective with tasks they made up.
SELECT pg_temp.revise('requirement_standing', 'WHEN ''attendance'' THEN (SELECT rate',
  'WHEN ''tasks'' THEN (SELECT count(*) FROM public.tasks t WHERE t.chapter_id = _chapter_id AND t.assigned_to = w.user_id AND t.created_by IS DISTINCT FROM w.user_id
        AND t.status = ''completed'' AND t.completed_at >= w.starts_at AND t.completed_at < w.due_at)
      WHEN ''hosted'' THEN (SELECT count(*) FROM public.events e WHERE e.chapter_id = _chapter_id AND e.status = ''scheduled'' AND e.start_time >= w.starts_at AND e.start_time < w.due_at
        AND coalesce(e.end_time, e.start_time) < now() AND (e.created_by = w.user_id OR EXISTS (SELECT 1 FROM public.event_organizers o WHERE o.event_id = e.id AND o.user_id = w.user_id)))
      WHEN ''attendance'' THEN (SELECT rate');

-- ---------------------------------------------------------------------------
-- What people choose to share
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN email_public boolean NOT NULL DEFAULT false, ADD COLUMN mentoring boolean NOT NULL DEFAULT false,
  ADD COLUMN mentoring_note text CHECK (char_length(mentoring_note) <= 300);
ALTER TABLE public.alumni ADD COLUMN email_public boolean NOT NULL DEFAULT false, ADD COLUMN mentoring boolean NOT NULL DEFAULT false,
  ADD COLUMN mentoring_note text CHECK (char_length(mentoring_note) <= 300);
ALTER TABLE public.chapters
  ADD CONSTRAINT chapter_description_length CHECK (char_length(description) <= 1000),
  ADD CONSTRAINT chapter_founded_year CHECK (founded_year BETWEEN 1900 AND 2100);

DO $$
DECLARE _def text; _edit text[];
BEGIN
  SELECT pg_get_functiondef('public.get_directory(uuid)'::regprocedure) INTO _def;
  FOREACH _edit SLICE 1 IN ARRAY ARRAY[
    ['industry text, location text)', 'industry text, location text, mentoring boolean, mentoring_note text)'],
    ['p.industry, p.location,', 'p.industry, p.location, p.email_public, p.mentoring, p.mentoring_note,'],
    ['m.user_id = _me OR _officer THEN m.email', 'm.user_id = _me OR _officer OR m.email_public THEN m.email'],
    ['a.user_id = _me OR _officer THEN a.email', 'a.user_id = _me OR _officer OR a.email_public THEN a.email'],
    ['coalesce(m.location, l.location)', 'coalesce(m.location, l.location), m.mentoring OR coalesce(l.mentoring, false), CASE WHEN m.mentoring THEN m.mentoring_note WHEN l.mentoring THEN l.mentoring_note END'],
    ['a.industry, a.location', 'a.industry, a.location, a.mentoring, CASE WHEN a.mentoring THEN a.mentoring_note END']] LOOP
    IF position(_edit[1] IN _def) = 0 THEN RAISE EXCEPTION 'Nothing to change in get_directory: %', _edit[1]; END IF;
    _def := replace(_def, _edit[1], _edit[2]);
  END LOOP;
  -- What a function returns can only change by making it again.
  DROP FUNCTION public.get_directory(uuid);
  EXECUTE _def;
END $$;
REVOKE ALL ON FUNCTION public.get_directory(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_directory(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Notices
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.membership_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _chapter text := (SELECT name FROM public.chapters WHERE id = NEW.chapter_id);
BEGIN
  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status <> 'pending') THEN
    INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
    SELECT a.user_id, 'New join request', left(coalesce((SELECT full_name FROM public.profiles WHERE user_id = NEW.user_id), 'Someone') || ' wants to join ' || _chapter, 500), 'member', '/admin/chapter', NEW.user_id
    FROM public.chapter_memberships a WHERE a.chapter_id = NEW.chapter_id AND a.role = 'admin' AND a.status = 'active';
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'active' AND NEW.user_id IS DISTINCT FROM auth.uid() THEN
    IF OLD.status <> 'active' THEN
      INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
      VALUES (NEW.user_id, CASE OLD.status WHEN 'pending' THEN 'You''re in' ELSE 'Access restored' END, 'You can now use ' || _chapter, 'member', '/', auth.uid());
    ELSIF NEW.role <> OLD.role OR NEW.title IS DISTINCT FROM OLD.title THEN
      INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
      VALUES (NEW.user_id, 'Your role changed', left(concat_ws(', ', NEW.title, CASE NEW.role WHEN 'admin' THEN 'Admin' WHEN 'e_board' THEN 'E-Board'
        WHEN 'committee_chairman' THEN 'Committee chair' WHEN 'alumni' THEN 'Alumni' ELSE 'Member' END), 500), 'member', '/members', auth.uid());
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER membership_notice AFTER INSERT OR UPDATE ON public.chapter_memberships FOR EACH ROW EXECUTE FUNCTION public.membership_notice();

CREATE FUNCTION public.event_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _row jsonb := to_jsonb(CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END);
  _user uuid := (_row->>'user_id')::uuid; _event public.events; _title text;
BEGIN
  SELECT * INTO _event FROM public.events WHERE id = (_row->>'event_id')::uuid;
  -- Nothing to say while an event or account is being deleted, or about one's own doing.
  IF _event.id IS NULL OR auth.uid() IS NULL OR _user = auth.uid() OR NOT public.is_chapter_member(_user, _event.chapter_id) THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME = 'event_organizers' THEN _title := 'You''re organizing an event';
  ELSIF TG_OP = 'DELETE' THEN _title := 'Attendance changed to absent';
  ELSIF _row->>'method' = 'manual' AND (TG_OP = 'INSERT' OR _row->>'status' IS DISTINCT FROM to_jsonb(OLD)->>'status') THEN _title := 'Attendance changed to ' || (_row->>'status');
  ELSE RETURN NULL; END IF;
  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  VALUES (_user, _title, left(_event.title, 500), 'event', '/events/' || _event.id, auth.uid());
  RETURN NULL;
END $$;
CREATE TRIGGER attendance_notice AFTER INSERT OR UPDATE OR DELETE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.event_notice();
CREATE TRIGGER organizer_notice AFTER INSERT ON public.event_organizers FOR EACH ROW EXECUTE FUNCTION public.event_notice();
REVOKE ALL ON FUNCTION public.membership_notice(), public.event_notice() FROM PUBLIC, anon, authenticated;
