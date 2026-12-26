-- Reporting content, blocking a person, and leaving nothing personal behind
-- when an account is deleted.

-- ---------------------------------------------------------------------------
-- Blocking: private to the person who does it
-- ---------------------------------------------------------------------------
CREATE TABLE public.member_blocks (
  blocker uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker, blocked),
  CONSTRAINT not_oneself CHECK (blocker <> blocked)
);
CREATE INDEX idx_member_blocks_blocked ON public.member_blocks(blocked);
ALTER TABLE public.member_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_blocks FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE, INSERT (blocked) ON public.member_blocks TO authenticated;
CREATE POLICY member_blocks_own ON public.member_blocks FOR ALL TO authenticated USING (blocker = auth.uid()) WITH CHECK (blocker = auth.uid());

CREATE FUNCTION public.has_blocked(_who uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.member_blocks WHERE blocker = auth.uid() AND blocked = _who) $$;

-- On top of the usual rules. People who review posts still see them, or they could not do that job.
CREATE POLICY posts_not_blocked ON public.posts AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT public.has_blocked(author_id) OR public.has_permission(chapter_id, 'moderate_feed'));
CREATE POLICY job_posts_not_blocked ON public.job_posts AS RESTRICTIVE FOR SELECT TO authenticated USING (NOT public.has_blocked(created_by));
CREATE POLICY task_comments_not_blocked ON public.task_activity AS RESTRICTIVE FOR SELECT TO authenticated USING (kind <> 'comment' OR NOT public.has_blocked(actor));

-- Someone who was blocked is told only that the mentor is not available.
DO $$
DECLARE _old text := pg_get_functiondef('public.ask_mentor(uuid,uuid,text)'::regprocedure);
  _was text := 'IF _mentor = _me OR NOT EXISTS';
BEGIN
  IF position(_was IN _old) = 0 THEN RAISE EXCEPTION 'Nothing to change in ask_mentor'; END IF;
  EXECUTE replace(_old, _was, 'IF _mentor = _me OR EXISTS (SELECT 1 FROM public.member_blocks b WHERE (b.blocker = _mentor AND b.blocked = _me) OR (b.blocker = _me AND b.blocked = _mentor)) OR NOT EXISTS');
END $$;

-- ---------------------------------------------------------------------------
-- Reports, read by chapter leaders
-- ---------------------------------------------------------------------------
CREATE TABLE public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('post','profile','comment','job')),
  target_id text NOT NULL,
  reported_user uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  -- What it said when it was reported, in case it is changed afterwards.
  excerpt text CHECK (char_length(excerpt) <= 500),
  reason text NOT NULL CHECK (reason IN ('harassment','hate','sexual','violence','false','spam','other')),
  details text CHECK (char_length(details) <= 500),
  reported_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX idx_content_reports_chapter ON public.content_reports(chapter_id, created_at DESC);
CREATE INDEX idx_content_reports_user ON public.content_reports(reported_user);
CREATE INDEX idx_content_reports_by ON public.content_reports(reported_by, created_at);
CREATE INDEX idx_content_reports_resolver ON public.content_reports(resolved_by);
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.content_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE (resolved_at) ON public.content_reports TO authenticated;
-- Never shown to the person it is about, even when they are a leader.
CREATE POLICY content_reports_select ON public.content_reports FOR SELECT TO authenticated
  USING (public.has_permission(chapter_id, 'moderate_feed') AND reported_user IS DISTINCT FROM auth.uid());
CREATE POLICY content_reports_update ON public.content_reports FOR UPDATE TO authenticated
  USING (public.has_permission(chapter_id, 'moderate_feed') AND reported_user IS DISTINCT FROM auth.uid());
CREATE FUNCTION public.report_resolved()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF (NEW.resolved_at IS NULL) = (OLD.resolved_at IS NULL) THEN RETURN NEW; END IF;
  NEW.resolved_at := CASE WHEN NEW.resolved_at IS NULL THEN NULL ELSE now() END;
  NEW.resolved_by := CASE WHEN NEW.resolved_at IS NULL THEN NULL ELSE auth.uid() END;
  PERFORM public.audit(NEW.chapter_id, CASE WHEN NEW.resolved_at IS NULL THEN 'report_reopened' ELSE 'report_resolved' END, 'report', NEW.id::text, jsonb_build_object('kind', NEW.kind));
  RETURN NEW;
END $$;
CREATE TRIGGER report_resolved BEFORE UPDATE ON public.content_reports FOR EACH ROW EXECUTE FUNCTION public.report_resolved();

CREATE FUNCTION public.report_content(_chapter_id uuid, _kind text, _target text, _reason text, _details text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _me uuid := auth.uid(); _about uuid; _text text; _found boolean := false;
BEGIN
  IF _me IS NULL OR NOT public.in_chapter(_chapter_id) THEN RAISE EXCEPTION 'Not a member of this chapter' USING ERRCODE = '42501'; END IF;
  -- Who it is about comes from the record, never from the person reporting.
  IF _kind = 'post' THEN
    SELECT author_id, caption, true INTO _about, _text, _found FROM public.posts WHERE id::text = _target AND chapter_id = _chapter_id AND status = 'approved';
  ELSIF _kind = 'job' THEN
    SELECT created_by, concat_ws(', ', title, company, description), true INTO _about, _text, _found FROM public.job_posts WHERE id::text = _target AND chapter_id = _chapter_id;
  ELSIF _kind = 'comment' THEN
    SELECT a.actor, a.detail, true INTO _about, _text, _found FROM public.task_activity a JOIN public.tasks t ON t.id = a.task_id
    WHERE a.id::text = _target AND a.kind = 'comment' AND t.chapter_id = _chapter_id AND (t.assigned_to = _me OR public.has_permission(_chapter_id, 'use_tasks'));
  ELSIF _kind = 'profile' THEN
    SELECT d.user_id, concat_ws(': ', d.full_name, d.bio), true INTO _about, _text, _found FROM public.get_directory(_chapter_id) d WHERE d.key = _target;
  END IF;
  IF NOT coalesce(_found, false) THEN RAISE EXCEPTION 'That is no longer here' USING ERRCODE = 'P0002'; END IF;
  IF _about = _me THEN RAISE EXCEPTION 'You cannot report yourself' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('report:' || _me::text));
  IF EXISTS (SELECT 1 FROM public.content_reports WHERE reported_by = _me AND kind = _kind AND target_id = _target AND resolved_at IS NULL) THEN RETURN; END IF;
  IF (SELECT count(*) FROM public.content_reports WHERE reported_by = _me AND created_at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'You have sent many reports today. Try again tomorrow' USING ERRCODE = '54000';
  END IF;
  INSERT INTO public.content_reports (chapter_id, kind, target_id, reported_user, excerpt, reason, details, reported_by)
  VALUES (_chapter_id, _kind, _target, _about, left(_text, 500), _reason, nullif(btrim(_details), ''), _me);
  INSERT INTO public.notifications (user_id, title, message, type, link)
  SELECT m.user_id, 'New report', 'A member reported a ' || _kind, 'system', '/admin/reports' FROM public.chapter_memberships m
  WHERE m.chapter_id = _chapter_id AND m.status = 'active' AND m.role IN ('admin','e_board') AND m.user_id IS DISTINCT FROM _about AND m.user_id <> _me;
END $$;

-- ---------------------------------------------------------------------------
-- People can delete what they made
-- ---------------------------------------------------------------------------
GRANT DELETE ON public.task_activity TO authenticated;
CREATE POLICY task_comments_delete ON public.task_activity FOR DELETE TO authenticated
  USING (kind = 'comment' AND (actor = auth.uid() OR public.manages_task(task_id)) AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id));
DROP POLICY announcements_delete ON public.announcements;
CREATE POLICY announcements_delete ON public.announcements FOR DELETE TO authenticated
  USING (public.has_permission(chapter_id, 'manage_announcements') OR (created_by = auth.uid() AND public.in_chapter(chapter_id)));

-- ---------------------------------------------------------------------------
-- Deleting an account
-- ---------------------------------------------------------------------------
-- Clears what the foreign keys would leave behind and returns the files to
-- remove. Only the delete-account function may call it, with the id from the
-- person's own token. Running it again is harmless.
CREATE FUNCTION public.erase_account_data(_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _email text; _files jsonb;
BEGIN
  IF EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id) THEN RETURN jsonb_build_object('blocked', 'platform_owner'); END IF;
  -- Older photos are named after the sign-in email. The address on the profile is not used: people can edit it to name someone else's photo.
  SELECT lower(email) || '.' INTO _email FROM auth.users WHERE id = _user_id AND email <> '';
  SELECT coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'name', o.name)), '[]') INTO _files FROM storage.objects o
  WHERE (o.bucket_id = 'avatars' AND (o.name LIKE _user_id::text || '/%' OR lower(left(o.name, length(_email))) = _email))
    OR (o.bucket_id = 'chapter-feed' AND split_part(o.name, '/', 2) = _user_id::text)
    -- Documents the chapter can see belong to the chapter; private ones go.
    OR (o.bucket_id = 'documents' AND o.name LIKE _user_id::text || '/%' AND NOT EXISTS (
      SELECT 1 FROM public.documents d WHERE coalesce(d.visibility, 'private') <> 'private' AND right(d.file_url, length(o.name)) = o.name));
  DELETE FROM public.documents WHERE created_by = _user_id AND coalesce(visibility, 'private') = 'private';
  DELETE FROM public.alumni WHERE user_id = _user_id;
  DELETE FROM public.violations WHERE user_id = _user_id;
  DELETE FROM public.direct_messages WHERE sender_id = _user_id;
  DELETE FROM public.messages WHERE sender_id = _user_id;
  DELETE FROM public.job_posts WHERE created_by = _user_id;
  DELETE FROM public.task_activity WHERE actor = _user_id AND kind = 'comment';
  RETURN jsonb_build_object('files', _files);
END $$;

REVOKE ALL ON FUNCTION public.has_blocked(uuid), public.report_content(uuid, text, text, text, text), public.report_resolved(), public.erase_account_data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_blocked(uuid), public.report_content(uuid, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.erase_account_data(uuid) TO service_role;
