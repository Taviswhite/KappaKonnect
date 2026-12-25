-- Jobs shared inside a chapter, and asking a mentor for help.
CREATE TABLE public.job_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) >= 1 AND char_length(title) <= 150),
  company text NOT NULL CHECK (char_length(btrim(company)) >= 1 AND char_length(company) <= 150),
  kind text NOT NULL DEFAULT 'full_time' CHECK (kind IN ('full_time','part_time','internship','other')),
  location text CHECK (char_length(location) <= 150),
  link text CHECK (char_length(link) <= 2048 AND link ~* '^https://[^[:space:]]+$'),
  description text CHECK (char_length(description) <= 3000),
  closes_on date NOT NULL DEFAULT (now() + interval '30 days')::date,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Old jobs help nobody.
  CONSTRAINT job_closes_within_six_months CHECK (closes_on <= (created_at + interval '185 days')::date)
);
CREATE INDEX idx_job_posts_chapter ON public.job_posts(chapter_id, closes_on);
CREATE INDEX idx_job_posts_author ON public.job_posts(created_by);
ALTER TABLE public.job_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_posts FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE, INSERT (chapter_id, title, company, kind, location, link, description, closes_on),
  UPDATE (title, company, kind, location, link, description, closes_on) ON public.job_posts TO authenticated;
CREATE POLICY job_posts_select ON public.job_posts FOR SELECT TO authenticated USING (public.in_chapter(chapter_id));
CREATE POLICY job_posts_insert ON public.job_posts FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.in_chapter(chapter_id));
CREATE POLICY job_posts_update ON public.job_posts FOR UPDATE TO authenticated USING (created_by = auth.uid() AND public.in_chapter(chapter_id));
CREATE POLICY job_posts_delete ON public.job_posts FOR DELETE TO authenticated
  USING (public.in_chapter(chapter_id) AND (created_by = auth.uid() OR public.has_permission(chapter_id, 'manage_announcements')));

CREATE TABLE public.mentor_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  mentor uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  asked_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_mentor_requests_asker ON public.mentor_requests(asked_by, created_at);
CREATE INDEX idx_mentor_requests_mentor ON public.mentor_requests(mentor);
CREATE INDEX idx_mentor_requests_chapter ON public.mentor_requests(chapter_id);
ALTER TABLE public.mentor_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mentor_requests FROM PUBLIC, anon, authenticated;

-- Sends the mentor a notice with the asker's own email, so the mentor's stays private until they answer.
CREATE FUNCTION public.ask_mentor(_chapter_id uuid, _mentor uuid, _message text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _me uuid := auth.uid(); _name text; _email text;
BEGIN
  IF _me IS NULL OR NOT public.in_chapter(_chapter_id) THEN RAISE EXCEPTION 'Not a member of this chapter' USING ERRCODE = '42501'; END IF;
  IF char_length(btrim(coalesce(_message, ''))) NOT BETWEEN 10 AND 300 THEN RAISE EXCEPTION 'Write between 10 and 300 characters' USING ERRCODE = '22023'; END IF;
  IF _mentor = _me OR NOT EXISTS (SELECT 1 FROM public.get_directory(_chapter_id) d WHERE d.user_id = _mentor AND d.mentoring) THEN
    RAISE EXCEPTION 'They are not offering to mentor' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('mentor:' || _me::text));
  IF EXISTS (SELECT 1 FROM public.mentor_requests WHERE asked_by = _me AND mentor = _mentor AND created_at > now() - interval '7 days') THEN
    RAISE EXCEPTION 'You asked them this week already' USING ERRCODE = '54000';
  END IF;
  IF (SELECT count(*) FROM public.mentor_requests WHERE asked_by = _me AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'You can ask five people a day' USING ERRCODE = '54000';
  END IF;
  SELECT p.full_name, u.email INTO _name, _email FROM public.profiles p JOIN auth.users u ON u.id = p.user_id WHERE p.user_id = _me;
  INSERT INTO public.mentor_requests (chapter_id, mentor, asked_by) VALUES (_chapter_id, _mentor, _me);
  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  VALUES (_mentor, left(coalesce(_name, 'A member') || ' asked for your help', 200), btrim(_message) || E'\nReply to ' || _email, 'member', '/members', _me);
END $$;
REVOKE ALL ON FUNCTION public.ask_mentor(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ask_mentor(uuid, uuid, text) TO authenticated;
