-- An announcement stays on Home until its time is up, or, with no time set,
-- until each member has opened it. Requirements are now called objectives.
ALTER TABLE public.announcements ADD COLUMN show_until timestamptz;
GRANT INSERT (show_until), UPDATE (show_until) ON public.announcements TO authenticated;

CREATE TABLE public.announcement_reads (
  announcement_id uuid NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id)
);
CREATE INDEX idx_announcement_reads_user ON public.announcement_reads(user_id);
ALTER TABLE public.announcement_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.announcement_reads FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT (announcement_id) ON public.announcement_reads TO authenticated;
CREATE POLICY announcement_reads_select ON public.announcement_reads FOR SELECT TO authenticated USING (user_id = auth.uid());
-- The lookup runs under the reader's own access to announcements.
CREATE POLICY announcement_reads_insert ON public.announcement_reads FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.announcements a WHERE a.id = announcement_id));

-- Only wording and links change in these; the rest of each function is kept as it is.
DO $$
DECLARE _edit record; _old text; _new text;
BEGIN
  FOR _edit IN SELECT * FROM (VALUES
    ('announcement_changed', '''/announcements''', '''/'''),
    ('moderate_post', '''/feed?view=mine''', '''/'''),
    ('save_requirement', '''/requirements''', '''/?tab=tasks'''),
    ('save_requirement', 'New requirement', 'New objective'),
    ('save_requirement', 'Not authorized to manage requirements', 'Not authorized to manage objectives'),
    ('save_requirement', 'Requirement not found', 'Objective not found'),
    ('send_reminders', '''/requirements''', '''/?tab=tasks'''),
    ('send_reminders', 'Requirement due ', 'Objective due '),
    ('flag_violations', 'Missed requirement', 'Missed objective')) v(fn, was, now_is) LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT _old FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = _edit.fn;
    _new := replace(_old, _edit.was, _edit.now_is);
    IF _new = _old THEN RAISE EXCEPTION 'Nothing to change in %: %', _edit.fn, _edit.was; END IF;
    EXECUTE _new;
  END LOOP;
END $$;
