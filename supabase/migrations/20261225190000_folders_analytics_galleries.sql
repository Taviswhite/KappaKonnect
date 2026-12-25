-- Who can open each document folder, event galleries through the moderated
-- feed, and one analytics report.

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------
ALTER TABLE public.document_folders
  ADD COLUMN access text NOT NULL DEFAULT 'everyone' CHECK (access IN ('everyone','members','leaders','committee')),
  ADD COLUMN committee_id uuid REFERENCES public.committees(id) ON DELETE SET NULL;
CREATE INDEX idx_document_folders_committee ON public.document_folders(committee_id);

-- Takes the row itself, so it also answers for one being inserted. A folder
-- whose committee was deleted is left to document managers.
CREATE FUNCTION public.can_open_folder(_f public.document_folders)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.in_chapter(_f.chapter_id) AND (public.has_permission(_f.chapter_id, 'manage_documents') OR CASE _f.access
    WHEN 'everyone' THEN true WHEN 'members' THEN public.is_current_member(_f.chapter_id)
    WHEN 'committee' THEN public.on_committee(auth.uid(), _f.committee_id)
    ELSE public.is_chapter_officer(_f.chapter_id) END)
$$;
-- May decide what a folder is for: document managers, and chairs for their own committee.
CREATE FUNCTION public.can_run_folder(_f public.document_folders)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.has_permission(_f.chapter_id, 'manage_documents') OR (_f.access = 'committee' AND public.is_committee_chair(_f.committee_id)) $$;

DROP POLICY folders_select ON public.document_folders;
DROP POLICY folders_insert ON public.document_folders;
DROP POLICY folders_update ON public.document_folders;
DROP POLICY folders_delete ON public.document_folders;
REVOKE ALL ON public.document_folders, public.documents, public.document_signatures FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_folders, public.documents TO authenticated;
GRANT SELECT, INSERT ON public.document_signatures TO authenticated;
CREATE POLICY folders_select ON public.document_folders FOR SELECT TO authenticated USING (public.can_open_folder(document_folders));
CREATE POLICY folders_insert ON public.document_folders FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND (public.can_run_folder(document_folders) OR (access = 'everyone' AND public.is_current_member(chapter_id))));
CREATE POLICY folders_update ON public.document_folders FOR UPDATE TO authenticated USING (public.can_run_folder(document_folders)) WITH CHECK (public.can_run_folder(document_folders));
CREATE POLICY folders_delete ON public.document_folders FOR DELETE TO authenticated
  USING (public.can_run_folder(document_folders) OR (created_by = auth.uid() AND access = 'everyone' AND public.is_current_member(chapter_id)));

CREATE FUNCTION public.check_folder()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.access <> 'committee' THEN NEW.committee_id := NULL;
  ELSIF NEW.committee_id IS NOT NULL AND public.committee_chapter(NEW.committee_id) IS DISTINCT FROM NEW.chapter_id THEN
    RAISE EXCEPTION 'Committee belongs to another chapter' USING ERRCODE = '42501';
  ELSIF NEW.committee_id IS NULL AND pg_trigger_depth() = 1 THEN
    RAISE EXCEPTION 'Choose a committee' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_folder BEFORE INSERT OR UPDATE ON public.document_folders FOR EACH ROW EXECUTE FUNCTION public.check_folder();

-- A document is at most as visible as the folder it is in.
CREATE OR REPLACE FUNCTION public.can_view_document(_doc public.documents)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.in_chapter(_doc.chapter_id) AND (
    _doc.created_by = auth.uid()
    OR public.has_permission(_doc.chapter_id, 'manage_documents')
    OR ((_doc.folder_id IS NULL OR EXISTS (SELECT 1 FROM public.document_folders f WHERE f.id = _doc.folder_id AND public.can_open_folder(f)))
      AND (_doc.visibility = 'public' OR (_doc.visibility = 'shared' AND EXISTS (
        SELECT 1 FROM public.chapter_memberships m
        WHERE m.user_id = auth.uid() AND m.chapter_id = _doc.chapter_id AND m.role::text = ANY (_doc.shared_with_roles))))))
$$;
-- Publishing to everyone in a folder: document managers, and chairs in their committee's folder.
CREATE FUNCTION public.can_publish_in(_chapter_id uuid, _folder_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.has_permission(_chapter_id, 'manage_documents')
    OR EXISTS (SELECT 1 FROM public.document_folders f WHERE f.id = _folder_id AND f.chapter_id = _chapter_id AND public.can_run_folder(f))
$$;
DROP POLICY documents_insert ON public.documents;
DROP POLICY documents_update ON public.documents;
DROP POLICY documents_delete ON public.documents;
CREATE POLICY documents_insert ON public.documents FOR INSERT TO authenticated WITH CHECK (
  created_by = auth.uid() AND public.in_chapter(chapter_id) AND (coalesce(visibility, 'private') <> 'public' OR public.can_publish_in(chapter_id, folder_id)));
CREATE POLICY documents_update ON public.documents FOR UPDATE TO authenticated
  USING (public.in_chapter(chapter_id) AND (created_by = auth.uid() OR public.has_permission(chapter_id, 'manage_documents')))
  WITH CHECK (public.in_chapter(chapter_id) AND (public.can_publish_in(chapter_id, folder_id) OR (created_by = auth.uid() AND coalesce(visibility, 'private') <> 'public')));
CREATE POLICY documents_delete ON public.documents FOR DELETE TO authenticated
  USING (public.in_chapter(chapter_id) AND (created_by = auth.uid() OR public.has_permission(chapter_id, 'manage_documents')));

CREATE FUNCTION public.check_document()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.folder_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.folder_id IS DISTINCT FROM OLD.folder_id) AND NOT EXISTS (
    SELECT 1 FROM public.document_folders f WHERE f.id = NEW.folder_id AND f.chapter_id = NEW.chapter_id AND (auth.uid() IS NULL OR public.can_open_folder(f))) THEN
    RAISE EXCEPTION 'You cannot use that folder' USING ERRCODE = '42501';
  END IF;
  -- Swapping the file would put earlier signatures on something nobody read.
  IF TG_OP = 'UPDATE' AND NEW.file_url IS DISTINCT FROM OLD.file_url AND EXISTS (SELECT 1 FROM public.document_signatures WHERE document_id = NEW.id) THEN
    RAISE EXCEPTION 'This document is already signed. Upload a new one instead' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_document BEFORE INSERT OR UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.check_document();

-- ---------------------------------------------------------------------------
-- Event galleries and achievements are ordinary moderated posts
-- ---------------------------------------------------------------------------
ALTER TABLE public.posts
  ADD COLUMN event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  ADD COLUMN achievement boolean NOT NULL DEFAULT false;
CREATE INDEX idx_posts_event ON public.posts(event_id);
DROP FUNCTION public.submit_post(uuid, text, text[]);
CREATE FUNCTION public.submit_post(_chapter_id uuid, _caption text, _paths text[], _event_id uuid DEFAULT NULL, _achievement boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _id uuid; _me uuid := auth.uid(); _count integer := coalesce(cardinality(_paths), 0); _limit integer;
BEGIN
  IF _me IS NULL OR NOT public.in_chapter(_chapter_id) THEN RAISE EXCEPTION 'Not a member of this chapter' USING ERRCODE = '42501'; END IF;
  IF _count NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'Add between 1 and 10 photos or videos' USING ERRCODE = '22023'; END IF;
  -- Only files this person uploaded, to this chapter, that really exist.
  IF (SELECT count(*) FROM storage.objects o WHERE o.bucket_id = 'chapter-feed' AND o.name = ANY (_paths)
      AND o.name LIKE _chapter_id::text || '/' || _me::text || '/%') <> _count THEN
    RAISE EXCEPTION 'Upload the files first' USING ERRCODE = '42501';
  END IF;
  IF _event_id IS NOT NULL THEN
    SELECT media_limit INTO _limit FROM public.events WHERE id = _event_id AND chapter_id = _chapter_id FOR UPDATE;
    IF _limit IS NULL OR NOT public.in_event_chapter(_event_id) THEN RAISE EXCEPTION 'Event not found' USING ERRCODE = '42501'; END IF;
    IF (SELECT count(*) FROM public.post_media m JOIN public.posts p ON p.id = m.post_id WHERE p.event_id = _event_id AND p.status IN ('pending','approved')) + _count > _limit THEN
      RAISE EXCEPTION 'This event''s gallery is full' USING ERRCODE = '54000';
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('posts:' || _me::text));
  IF (SELECT count(*) FROM public.posts WHERE author_id = _me AND chapter_id = _chapter_id AND status = 'pending') >= 10 THEN
    RAISE EXCEPTION 'You have 10 posts waiting for review' USING ERRCODE = '54000';
  END IF;
  INSERT INTO public.posts (chapter_id, author_id, caption, event_id, achievement) VALUES (_chapter_id, _me, nullif(btrim(_caption), ''), _event_id, coalesce(_achievement, false)) RETURNING id INTO _id;
  INSERT INTO public.post_media (post_id, path, kind, position)
  SELECT _id, p, CASE WHEN p ~ '\.(mp4|mov|webm)$' THEN 'video' ELSE 'image' END, n FROM unnest(_paths) WITH ORDINALITY u(p, n);
  RETURN _id;
END $$;
-- Photos of an E-Board or committee event stay with the people who can see the event.
DROP POLICY posts_select ON public.posts;
CREATE POLICY posts_select ON public.posts FOR SELECT TO authenticated
  USING (public.in_chapter(chapter_id) AND (author_id = auth.uid() OR public.has_permission(chapter_id, 'moderate_feed')
    OR (status = 'approved' AND (event_id IS NULL OR public.in_event_chapter(event_id)))));

-- ---------------------------------------------------------------------------
-- Analytics. Every figure comes from the same records and rules used elsewhere.
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.chapter_analytics(_chapter_id uuid, _from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _zone text;
BEGIN
  IF NOT public.has_permission(_chapter_id, 'view_analytics') THEN RAISE EXCEPTION 'Not authorized to view analytics' USING ERRCODE = '42501'; END IF;
  IF _from IS NULL OR _to IS NULL OR _to <= _from OR _to > _from + interval '3 years' THEN RAISE EXCEPTION 'Choose a period of up to three years' USING ERRCODE = '22023'; END IF;
  SELECT timezone INTO _zone FROM public.chapters WHERE id = _chapter_id;
  RETURN (WITH facts AS (
    SELECT f.*, date_trunc('month', e.start_time AT TIME ZONE _zone) AS month FROM public.attendance_facts(_chapter_id, _from, _to) f JOIN public.events e ON e.id = f.event_id
  ), held AS (
    SELECT e.id, date_trunc('month', e.start_time AT TIME ZONE _zone) AS month,
      (SELECT count(*) FROM public.attendance a WHERE a.event_id = e.id AND a.status = 'present') AS present,
      (SELECT count(*) FROM public.event_guests g WHERE g.event_id = e.id AND g.checked_in_at IS NOT NULL) AS guests
    FROM public.events e WHERE e.chapter_id = _chapter_id AND e.status = 'scheduled' AND e.start_time >= _from AND e.start_time < _to AND coalesce(e.end_time, e.start_time) < now()
  ) SELECT jsonb_build_object(
    'members', (SELECT count(*) FROM public.chapter_memberships WHERE chapter_id = _chapter_id AND status = 'active' AND role <> 'alumni'),
    'alumni', (SELECT count(*) FROM public.get_directory(_chapter_id) d WHERE d.role = 'alumni'),
    'joined', (SELECT count(*) FROM public.chapter_memberships WHERE chapter_id = _chapter_id AND status = 'active' AND role <> 'alumni' AND joined_at >= _from AND joined_at < _to),
    'events', (SELECT count(*) FROM held), 'guests', (SELECT coalesce(sum(guests), 0) FROM held), 'average', (SELECT round(avg(present), 1) FROM held),
    'rate', (SELECT round(100.0 * count(*) FILTER (WHERE attended) / nullif(count(*) FILTER (WHERE NOT excused), 0), 1) FROM facts),
    'months', (SELECT coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.month, 'YYYY-MM'), 'events', (SELECT count(*) FROM held h WHERE h.month = m.month), 'present', (SELECT coalesce(sum(present), 0) FROM held h WHERE h.month = m.month),
        'rate', (SELECT round(100.0 * count(*) FILTER (WHERE attended) / nullif(count(*) FILTER (WHERE NOT excused), 0), 1) FROM facts f WHERE f.month = m.month)) ORDER BY m.month), '[]')
      FROM generate_series(date_trunc('month', _from AT TIME ZONE _zone), date_trunc('month', (least(_to, now()) - interval '1 second') AT TIME ZONE _zone), interval '1 month') m(month)),
    'tasks', (SELECT jsonb_build_object('done', count(*) FILTER (WHERE status = 'completed' AND completed_at >= _from AND completed_at < _to), 'open', count(*) FILTER (WHERE status <> 'completed'),
        'overdue', count(*) FILTER (WHERE status <> 'completed' AND due_date < now())) FROM public.tasks WHERE chapter_id = _chapter_id),
    'requirements', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'met', s.met, 'total', s.total) ORDER BY r.due_at), '[]')
      FROM public.requirements r JOIN (SELECT requirement_id, count(*) FILTER (WHERE status = 'met') AS met, count(*) FILTER (WHERE status <> 'exempt') AS total FROM public.requirement_standing(_chapter_id) GROUP BY 1) s ON s.requirement_id = r.id
      WHERE r.due_at >= _from AND r.starts_at < _to),
    'committees', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'members', (SELECT count(*) FROM public.committee_members cm WHERE cm.committee_id = c.id),
        'done', (SELECT count(*) FROM public.tasks t WHERE t.committee_id = c.id AND t.status = 'completed' AND t.completed_at >= _from AND t.completed_at < _to),
        'open', (SELECT count(*) FROM public.tasks t WHERE t.committee_id = c.id AND t.status <> 'completed')) ORDER BY c.name), '[]') FROM public.committees c WHERE c.chapter_id = _chapter_id)));
END $$;

-- Opens one violation per member and reason, from the same figures members see.
CREATE FUNCTION public.flag_violations(_chapter_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _n integer;
BEGIN
  IF NOT public.is_chapter_officer(_chapter_id) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501'; END IF;
  WITH found AS (
    SELECT r.user_id, 'Low attendance' AS kind, format('Attendance %s%%, below %s%% (%s of %s events)', r.rate, c.attendance_threshold, r.attended, r.eligible - r.excused) AS why
    FROM public.attendance_report(_chapter_id) r JOIN public.chapters c ON c.id = _chapter_id WHERE r.rate < c.attendance_threshold
    UNION ALL
    SELECT s.user_id, 'Missed requirement', string_agg(q.title, ', ') FROM public.requirement_standing(_chapter_id) s JOIN public.requirements q ON q.id = s.requirement_id WHERE s.status = 'missed' GROUP BY 1
    UNION ALL
    SELECT assigned_to, 'Overdue task', string_agg(title, ', ') FROM public.tasks WHERE chapter_id = _chapter_id AND assigned_to IS NOT NULL AND status <> 'completed' AND due_date < now() GROUP BY 1
  )
  INSERT INTO public.violations (chapter_id, user_id, violation_type, description, severity, created_by)
  SELECT _chapter_id, f.user_id, f.kind, left(f.why, 1000), 'medium', auth.uid() FROM found f
  WHERE public.is_chapter_member(f.user_id, _chapter_id) AND NOT EXISTS (
    SELECT 1 FROM public.violations v WHERE v.chapter_id = _chapter_id AND v.user_id = f.user_id AND v.violation_type = f.kind AND v.resolved_at IS NULL);
  GET DIAGNOSTICS _n = ROW_COUNT;
  PERFORM public.audit(_chapter_id, 'violations_checked', 'violations', NULL, jsonb_build_object('created', _n));
  RETURN _n;
END $$;

REVOKE ALL ON FUNCTION public.can_open_folder(public.document_folders), public.can_run_folder(public.document_folders), public.can_publish_in(uuid, uuid), public.check_folder(), public.check_document(),
  public.submit_post(uuid, text, text[], uuid, boolean), public.chapter_analytics(uuid, timestamptz, timestamptz), public.flag_violations(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_open_folder(public.document_folders), public.can_run_folder(public.document_folders), public.can_publish_in(uuid, uuid),
  public.submit_post(uuid, text, text[], uuid, boolean), public.chapter_analytics(uuid, timestamptz, timestamptz), public.flag_violations(uuid) TO authenticated;
