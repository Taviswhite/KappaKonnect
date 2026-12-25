-- Nested tasks with history and files, requirements measured from real
-- records, and scheduled reminders.

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
ALTER TABLE public.tasks
  ADD COLUMN parent_id uuid REFERENCES public.tasks(id) ON DELETE CASCADE,
  ADD COLUMN committee_id uuid REFERENCES public.committees(id) ON DELETE SET NULL,
  ADD COLUMN event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  ADD COLUMN blocked_by uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  ADD COLUMN repeats text CHECK (repeats IN ('weekly','monthly')),
  ADD COLUMN completed_at timestamptz;
CREATE INDEX idx_tasks_parent ON public.tasks(parent_id);
CREATE INDEX idx_tasks_committee ON public.tasks(committee_id);
CREATE INDEX idx_tasks_event ON public.tasks(event_id);
CREATE INDEX idx_tasks_blocked_by ON public.tasks(blocked_by);
CREATE INDEX idx_tasks_assigned ON public.tasks(assigned_to);

-- Runs this task, or any task it sits under.
CREATE FUNCTION public.manages_task(_task_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH RECURSIVE up AS (
    SELECT id, parent_id, chapter_id, created_by, committee_id FROM public.tasks WHERE id = _task_id
    UNION SELECT t.id, t.parent_id, t.chapter_id, t.created_by, t.committee_id FROM public.tasks t JOIN up ON t.id = up.parent_id)
  SELECT EXISTS (SELECT 1 FROM up WHERE public.has_permission(chapter_id, 'manage_tasks')
    OR (created_by = auth.uid() AND public.has_permission(chapter_id, 'use_tasks')) OR public.is_committee_chair(committee_id))
$$;
-- May move it along: whoever runs it, whoever has it, or its committee while nobody does.
CREATE FUNCTION public.works_on_task(_task_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = _task_id AND public.in_chapter(t.chapter_id)
    AND (t.assigned_to = auth.uid() OR (t.assigned_to IS NULL AND public.on_committee(auth.uid(), t.committee_id))))
    OR public.manages_task(_task_id)
$$;

DROP POLICY tasks_select ON public.tasks;
DROP POLICY tasks_insert ON public.tasks;
DROP POLICY tasks_update ON public.tasks;
DROP POLICY tasks_delete ON public.tasks;
REVOKE ALL ON public.tasks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
CREATE POLICY tasks_select ON public.tasks FOR SELECT TO authenticated
  USING (public.in_chapter(chapter_id) AND (assigned_to = auth.uid() OR public.has_permission(chapter_id, 'use_tasks')));
CREATE POLICY tasks_insert ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.has_permission(chapter_id, 'use_tasks') AND (parent_id IS NULL OR public.works_on_task(parent_id)));
CREATE POLICY tasks_update ON public.tasks FOR UPDATE TO authenticated USING (public.works_on_task(id));
CREATE POLICY tasks_delete ON public.tasks FOR DELETE TO authenticated USING (public.manages_task(id));

DROP TRIGGER check_task_assignment_on_insert ON public.tasks;
DROP TRIGGER check_task_assignment_on_update ON public.tasks;
DROP FUNCTION public.check_task_assignment_permission();
CREATE FUNCTION public.check_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _me uuid := auth.uid();
  -- Clean-up after a deleted committee, event or account is not a person's edit.
  _by_hand boolean := _me IS NOT NULL AND pg_trigger_depth() = 1;
  _parent public.tasks; _depth integer; _name text;
BEGIN
  IF NEW.parent_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.parent_id IS DISTINCT FROM OLD.parent_id) THEN
    SELECT * INTO _parent FROM public.tasks WHERE id = NEW.parent_id;
    IF _parent.chapter_id IS DISTINCT FROM NEW.chapter_id THEN RAISE EXCEPTION 'That task belongs to another chapter' USING ERRCODE = '42501'; END IF;
    WITH RECURSIVE up AS (SELECT id, parent_id, 1 AS n FROM public.tasks WHERE id = NEW.parent_id
      UNION ALL SELECT t.id, t.parent_id, up.n + 1 FROM public.tasks t JOIN up ON t.id = up.parent_id WHERE up.n < 10)
    SELECT CASE WHEN bool_or(id = NEW.id) THEN 99 ELSE max(n) END INTO _depth FROM up;
    IF _depth >= 5 THEN RAISE EXCEPTION 'Subtasks can only go five levels deep' USING ERRCODE = '22023'; END IF;
    IF TG_OP = 'INSERT' AND NEW.committee_id IS NULL THEN NEW.committee_id := _parent.committee_id; END IF;
  END IF;
  IF NEW.committee_id IS NOT NULL AND public.committee_chapter(NEW.committee_id) IS DISTINCT FROM NEW.chapter_id
     OR NEW.event_id IS NOT NULL AND (SELECT chapter_id FROM public.events WHERE id = NEW.event_id) IS DISTINCT FROM NEW.chapter_id
     OR NEW.blocked_by IS NOT NULL AND (SELECT chapter_id FROM public.tasks WHERE id = NEW.blocked_by) IS DISTINCT FROM NEW.chapter_id THEN
    RAISE EXCEPTION 'That belongs to another chapter' USING ERRCODE = '42501';
  END IF;
  IF NEW.blocked_by IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.blocked_by IS DISTINCT FROM OLD.blocked_by) AND EXISTS (
    WITH RECURSIVE wait AS (SELECT id, blocked_by FROM public.tasks WHERE id = NEW.blocked_by
      UNION SELECT t.id, t.blocked_by FROM public.tasks t JOIN wait ON t.id = wait.blocked_by)
    SELECT 1 FROM wait WHERE id = NEW.id) THEN
    RAISE EXCEPTION 'Those tasks would wait for each other' USING ERRCODE = '22023';
  END IF;

  IF _by_hand AND TG_OP = 'UPDATE' AND NOT public.manages_task(OLD.id) THEN
    IF to_jsonb(NEW) - '{status,assigned_to,updated_at,completed_at}'::text[] <> to_jsonb(OLD) - '{status,assigned_to,updated_at,completed_at}'::text[]
       OR (NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NOT (OLD.assigned_to IS NULL AND NEW.assigned_to = _me)) THEN
      RAISE EXCEPTION 'You can only update the status of this task' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF NEW.assigned_to IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to) THEN
    IF NOT public.is_chapter_member(NEW.assigned_to, NEW.chapter_id) THEN
      RAISE EXCEPTION 'Tasks can only be assigned to members of this chapter' USING ERRCODE = '42501';
    END IF;
    IF _by_hand AND NEW.assigned_to <> _me AND NOT (public.has_permission(NEW.chapter_id, 'manage_tasks')
      OR public.has_chapter_role(_me, NEW.chapter_id, 'committee_chairman')
      OR (public.is_committee_chair(NEW.committee_id) AND public.on_committee(NEW.assigned_to, NEW.committee_id))) THEN
      RAISE EXCEPTION 'You cannot assign tasks to this member' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.status = 'completed' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'completed') THEN
    SELECT title INTO _name FROM public.tasks WHERE id = NEW.blocked_by AND status <> 'completed';
    IF _name IS NULL THEN SELECT title INTO _name FROM public.tasks WHERE parent_id = NEW.id AND status <> 'completed' LIMIT 1; END IF;
    IF _name IS NOT NULL THEN RAISE EXCEPTION 'Finish "%" first', _name USING ERRCODE = '55000'; END IF;
    NEW.completed_at := now();
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_task BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.check_task();

CREATE TABLE public.task_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  actor uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('created','status','assigned','edited','comment','file')),
  detail text CHECK (char_length(detail) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comment_has_text CHECK (kind <> 'comment' OR char_length(btrim(coalesce(detail, ''))) > 0)
);
CREATE INDEX idx_task_activity_task ON public.task_activity(task_id, created_at);
CREATE INDEX idx_task_activity_actor ON public.task_activity(actor);
CREATE TABLE public.task_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  path text NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  uploaded_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT file_in_task_folder CHECK (split_part(path, '/', 2) = task_id::text)
);
CREATE INDEX idx_task_files_task ON public.task_files(task_id);
CREATE INDEX idx_task_files_uploader ON public.task_files(uploaded_by);
ALTER TABLE public.task_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.task_activity, public.task_files FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT (task_id, actor, kind, detail) ON public.task_activity TO authenticated;
GRANT SELECT, DELETE, INSERT (task_id, path, name) ON public.task_files TO authenticated;
-- The lookups on tasks run under the reader's own access.
CREATE POLICY task_activity_select ON public.task_activity FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id));
CREATE POLICY task_activity_comment ON public.task_activity FOR INSERT TO authenticated
  WITH CHECK (kind = 'comment' AND actor = auth.uid() AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id));
CREATE POLICY task_files_select ON public.task_files FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id));
CREATE POLICY task_files_insert ON public.task_files FOR INSERT TO authenticated WITH CHECK (uploaded_by = auth.uid() AND public.works_on_task(task_id));
CREATE POLICY task_files_delete ON public.task_files FOR DELETE TO authenticated USING (uploaded_by = auth.uid() OR public.manages_task(task_id));

-- Files: <chapter>/<task>/<random>.<ext>
CREATE FUNCTION public.can_upload_task_file(_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF _name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]{1,5}$' THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM public.tasks WHERE id = split_part(_name, '/', 2)::uuid AND chapter_id = split_part(_name, '/', 1)::uuid)
    AND public.works_on_task(split_part(_name, '/', 2)::uuid)
    AND (SELECT count(*) < 20 FROM public.task_files WHERE task_id = split_part(_name, '/', 2)::uuid);
END $$;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('task-files', 'task-files', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','application/pdf','text/plain','text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation']);
CREATE POLICY task_files_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'task-files' AND public.can_upload_task_file(name));
CREATE POLICY task_files_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'task-files' AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.id::text = split_part(objects.name, '/', 2)));
CREATE POLICY task_files_remove ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'task-files' AND EXISTS (SELECT 1 FROM public.task_files f WHERE f.path = objects.name AND (f.uploaded_by = auth.uid() OR public.manages_task(f.task_id))));

CREATE FUNCTION public.task_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _me uuid := auth.uid(); _next timestamptz;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM public.chapters WHERE id = OLD.chapter_id) THEN
      PERFORM public.audit(OLD.chapter_id, 'task_deleted', 'task', OLD.id::text, jsonb_build_object('title', OLD.title));
    END IF;
    RETURN NULL;
  END IF;
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.task_activity (task_id, actor, kind) VALUES (NEW.id, _me, 'created');
    IF NEW.assigned_to IS NULL AND NEW.committee_id IS NOT NULL AND NEW.parent_id IS NULL AND NEW.status <> 'completed' THEN
      INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
      SELECT cm.user_id, 'New committee task', left(NEW.title, 500), 'task', '/tasks/' || NEW.id, _me
      FROM public.committee_members cm WHERE cm.committee_id = NEW.committee_id AND cm.user_id IS DISTINCT FROM _me AND public.is_chapter_member(cm.user_id, NEW.chapter_id);
    END IF;
    RETURN NULL;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES (NEW.id, _me, 'status', NEW.status);
  END IF;
  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
    INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES (NEW.id, _me, 'assigned', NEW.assigned_to::text);
  END IF;
  IF (NEW.title, NEW.description, NEW.due_date, NEW.priority) IS DISTINCT FROM (OLD.title, OLD.description, OLD.due_date, OLD.priority) THEN
    INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES (NEW.id, _me, 'edited', concat_ws(', ',
      CASE WHEN NEW.title IS DISTINCT FROM OLD.title THEN 'title' END, CASE WHEN NEW.description IS DISTINCT FROM OLD.description THEN 'details' END,
      CASE WHEN NEW.due_date IS DISTINCT FROM OLD.due_date THEN 'due date' END, CASE WHEN NEW.priority IS DISTINCT FROM OLD.priority THEN 'priority' END));
  END IF;
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    IF NEW.created_by IS NOT NULL AND NEW.created_by IS DISTINCT FROM _me AND public.is_chapter_member(NEW.created_by, NEW.chapter_id) THEN
      INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
      VALUES (NEW.created_by, 'Task completed', left(NEW.title, 500), 'task', '/tasks/' || NEW.id, _me);
    END IF;
    IF NEW.repeats IS NOT NULL THEN
      _next := coalesce(NEW.due_date, now());
      LOOP
        _next := _next + CASE NEW.repeats WHEN 'weekly' THEN interval '7 days' ELSE interval '1 month' END;
        EXIT WHEN _next > now();
      END LOOP;
      INSERT INTO public.tasks (chapter_id, title, description, priority, assigned_to, committee_id, event_id, parent_id, created_by, due_date, repeats, status)
      VALUES (NEW.chapter_id, NEW.title, NEW.description, NEW.priority, NEW.assigned_to, NEW.committee_id, NEW.event_id, NEW.parent_id, NEW.created_by, _next, NEW.repeats, 'todo');
      -- Reopening and finishing it again must not start a second series.
      UPDATE public.tasks SET repeats = NULL WHERE id = NEW.id;
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER task_changed AFTER INSERT OR UPDATE OR DELETE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.task_changed();
CREATE FUNCTION public.task_file_added()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES (NEW.task_id, auth.uid(), 'file', NEW.name); RETURN NULL; END $$;
CREATE TRIGGER task_file_added AFTER INSERT ON public.task_files FOR EACH ROW EXECUTE FUNCTION public.task_file_added();

CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.assigned_to IS NULL OR NEW.assigned_to IS NOT DISTINCT FROM auth.uid() OR NEW.status = 'completed' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN RETURN NULL; END IF;
  INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
  VALUES (NEW.assigned_to, 'New task', left(NEW.title, 500), 'task', '/tasks/' || NEW.id, auth.uid());
  RETURN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- Requirements
-- ---------------------------------------------------------------------------
CREATE TABLE public.requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) >= 1 AND char_length(title) <= 200),
  description text CHECK (char_length(description) <= 2000),
  -- events: attended events; attendance: rate at required events; document: signed; manual: credited by a leader
  kind text NOT NULL CHECK (kind IN ('events','attendance','document','manual')),
  target numeric NOT NULL CHECK (target > 0 AND target <= 10000),
  unit text CHECK (char_length(unit) <= 30),
  event_kind text CHECK (event_kind IN ('meeting','service','social','program','fundraiser','other')),
  document_id uuid REFERENCES public.documents(id) ON DELETE SET NULL,
  term text CHECK (char_length(term) <= 40),
  starts_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all','committee','selected')),
  committee_id uuid REFERENCES public.committees(id) ON DELETE SET NULL,
  archived_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT requirement_period CHECK (due_at > starts_at),
  CONSTRAINT requirement_percentage CHECK (kind <> 'attendance' OR target <= 100)
);
CREATE INDEX idx_requirements_chapter ON public.requirements(chapter_id, due_at);
CREATE INDEX idx_requirements_document ON public.requirements(document_id);
CREATE INDEX idx_requirements_committee ON public.requirements(committee_id);
CREATE INDEX idx_requirements_author ON public.requirements(created_by);
CREATE TABLE public.requirement_people (
  requirement_id uuid NOT NULL REFERENCES public.requirements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (requirement_id, user_id)
);
CREATE INDEX idx_requirement_people_user ON public.requirement_people(user_id);
-- Credit, and every exception to the rules, with who gave it and why.
CREATE TABLE public.requirement_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requirement_id uuid NOT NULL REFERENCES public.requirements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('credit','exempt','extend')),
  amount numeric CHECK (amount > 0 AND amount <= 10000),
  new_due_at timestamptz,
  note text NOT NULL CHECK (char_length(btrim(note)) BETWEEN 3 AND 500),
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT record_fits_kind CHECK ((kind = 'credit') = (amount IS NOT NULL) AND (kind = 'extend') = (new_due_at IS NOT NULL))
);
CREATE INDEX idx_requirement_records ON public.requirement_records(requirement_id, user_id);
CREATE INDEX idx_requirement_records_user ON public.requirement_records(user_id);
CREATE INDEX idx_requirement_records_author ON public.requirement_records(created_by);

CREATE FUNCTION public.requirement_chapter(_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT chapter_id FROM public.requirements WHERE id = _id $$;
CREATE FUNCTION public.requirement_applies(_r public.requirements, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT CASE _r.audience WHEN 'all' THEN true
    WHEN 'committee' THEN EXISTS (SELECT 1 FROM public.committee_members WHERE committee_id = _r.committee_id AND user_id = _user_id)
    ELSE EXISTS (SELECT 1 FROM public.requirement_people WHERE requirement_id = _r.id AND user_id = _user_id) END
$$;

-- Everyone's standing, worked out from the records each time. Internal.
CREATE FUNCTION public.requirement_standing(_chapter_id uuid, _requirement_id uuid DEFAULT NULL)
RETURNS TABLE (requirement_id uuid, user_id uuid, value numeric, due_at timestamptz, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH r AS (
    SELECT * FROM public.requirements q WHERE q.chapter_id = _chapter_id AND CASE WHEN _requirement_id IS NULL THEN q.archived_at IS NULL ELSE q.id = _requirement_id END
  ), rates AS (
    SELECT r.id, f.user_id, round(100.0 * count(*) FILTER (WHERE f.attended) / nullif(count(*) FILTER (WHERE NOT f.excused), 0), 1) AS rate
    FROM r CROSS JOIN LATERAL public.attendance_facts(_chapter_id, r.starts_at, r.due_at) f WHERE r.kind = 'attendance' GROUP BY 1, 2
  ), who AS (
    SELECT r AS req, r.id, r.kind, r.target, r.starts_at, r.event_kind, r.document_id, m.user_id,
      coalesce((SELECT max(x.new_due_at) FROM public.requirement_records x WHERE x.requirement_id = r.id AND x.user_id = m.user_id AND x.kind = 'extend'), r.due_at) AS due_at,
      EXISTS (SELECT 1 FROM public.requirement_records x WHERE x.requirement_id = r.id AND x.user_id = m.user_id AND x.kind = 'exempt') AS exempt
    FROM r JOIN public.chapter_memberships m ON m.chapter_id = _chapter_id AND m.status = 'active' AND m.role <> 'alumni' AND m.joined_at <= r.due_at
    WHERE public.requirement_applies(r, m.user_id)
  ), counted AS (
    SELECT w.*, CASE w.kind
      WHEN 'manual' THEN (SELECT coalesce(sum(x.amount), 0) FROM public.requirement_records x WHERE x.requirement_id = w.id AND x.user_id = w.user_id AND x.kind = 'credit')
      WHEN 'document' THEN (SELECT count(*) FROM public.document_signatures s WHERE s.document_id = w.document_id AND s.user_id = w.user_id)
      WHEN 'attendance' THEN (SELECT rate FROM rates WHERE rates.id = w.id AND rates.user_id = w.user_id)
      ELSE (SELECT count(*) FROM public.attendance a JOIN public.events e ON e.id = a.event_id
        WHERE a.user_id = w.user_id AND a.status = 'present' AND e.chapter_id = _chapter_id AND e.status = 'scheduled' AND e.start_time >= w.starts_at AND e.start_time < w.due_at
          AND CASE WHEN w.event_kind IS NULL THEN true
            WHEN w.event_kind = 'meeting' THEN e.meeting_type IS NOT NULL OR coalesce(e.event_type, 'meeting') IN ('meeting','executive','committee')
            ELSE e.meeting_type IS NULL AND e.event_type = w.event_kind END) END AS value
    FROM who w
  )
  SELECT id, user_id, value, due_at, CASE WHEN exempt THEN 'exempt' WHEN value >= target THEN 'met' WHEN now() > due_at THEN 'missed' ELSE 'open' END FROM counted
$$;
CREATE FUNCTION public.requirement_progress(_chapter_id uuid, _requirement_id uuid DEFAULT NULL)
RETURNS TABLE (requirement_id uuid, user_id uuid, value numeric, due_at timestamptz, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT s.* FROM public.requirement_standing(_chapter_id, _requirement_id) s
  WHERE public.in_chapter(_chapter_id) AND (s.user_id = auth.uid() OR public.has_permission(_chapter_id, 'manage_requirements') OR public.has_permission(_chapter_id, 'view_analytics'))
$$;

-- Creates or edits a requirement together with the people it is for.
CREATE FUNCTION public.save_requirement(_chapter_id uuid, _id uuid, _fields jsonb, _people uuid[] DEFAULT '{}')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _r public.requirements; _new boolean := _id IS NULL;
BEGIN
  IF NOT public.has_permission(_chapter_id, 'manage_requirements') THEN RAISE EXCEPTION 'Not authorized to manage requirements' USING ERRCODE = '42501'; END IF;
  _r := jsonb_populate_record(NULL::public.requirements, _fields);
  IF _r.kind <> 'document' THEN _r.document_id := NULL; END IF;
  IF _r.kind <> 'events' THEN _r.event_kind := NULL; END IF;
  IF _r.kind = 'document' THEN _r.target := 1; END IF;
  IF _r.audience <> 'committee' THEN _r.committee_id := NULL; END IF;
  IF _r.kind = 'document' AND (SELECT chapter_id FROM public.documents WHERE id = _r.document_id) IS DISTINCT FROM _chapter_id THEN
    RAISE EXCEPTION 'Choose a document from this chapter' USING ERRCODE = '22023';
  END IF;
  IF _r.audience = 'committee' AND public.committee_chapter(_r.committee_id) IS DISTINCT FROM _chapter_id THEN
    RAISE EXCEPTION 'Choose a committee from this chapter' USING ERRCODE = '22023';
  END IF;
  IF _r.audience = 'selected' AND NOT EXISTS (SELECT 1 FROM unnest(_people) u WHERE public.is_chapter_member(u, _chapter_id)) THEN
    RAISE EXCEPTION 'Choose at least one member' USING ERRCODE = '22023';
  END IF;
  IF _new THEN
    INSERT INTO public.requirements (chapter_id, title, description, kind, target, unit, event_kind, document_id, term, starts_at, due_at, audience, committee_id, created_by)
    VALUES (_chapter_id, _r.title, _r.description, _r.kind, _r.target, _r.unit, _r.event_kind, _r.document_id, _r.term, _r.starts_at, _r.due_at, _r.audience, _r.committee_id, auth.uid())
    RETURNING id INTO _id;
  ELSE
    UPDATE public.requirements SET title = _r.title, description = _r.description, kind = _r.kind, target = _r.target, unit = _r.unit, event_kind = _r.event_kind,
      document_id = _r.document_id, term = _r.term, starts_at = _r.starts_at, due_at = _r.due_at, audience = _r.audience, committee_id = _r.committee_id
    WHERE id = _id AND chapter_id = _chapter_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Requirement not found' USING ERRCODE = 'P0002'; END IF;
    DELETE FROM public.requirement_people WHERE requirement_id = _id;
  END IF;
  IF _r.audience = 'selected' THEN
    INSERT INTO public.requirement_people SELECT _id, u FROM (SELECT DISTINCT unnest(_people) u) p WHERE public.is_chapter_member(u, _chapter_id);
  END IF;
  IF _new AND _r.due_at > now() THEN
    INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
    SELECT s.user_id, 'New requirement', left(_r.title, 500), 'task', '/requirements', auth.uid()
    FROM public.requirement_standing(_chapter_id, _id) s WHERE s.user_id <> auth.uid();
  END IF;
  RETURN _id;
END $$;

ALTER TABLE public.requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requirement_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requirement_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.requirements, public.requirement_people, public.requirement_records FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE, UPDATE (archived_at) ON public.requirements TO authenticated;
GRANT SELECT ON public.requirement_people TO authenticated;
GRANT SELECT, DELETE, INSERT (requirement_id, user_id, kind, amount, new_due_at, note) ON public.requirement_records TO authenticated;
CREATE POLICY requirements_select ON public.requirements FOR SELECT TO authenticated USING (public.is_current_member(chapter_id) OR public.has_permission(chapter_id, 'manage_requirements'));
CREATE POLICY requirements_update ON public.requirements FOR UPDATE TO authenticated USING (public.has_permission(chapter_id, 'manage_requirements'));
CREATE POLICY requirements_delete ON public.requirements FOR DELETE TO authenticated USING (public.has_permission(chapter_id, 'manage_requirements'));
CREATE POLICY requirement_people_select ON public.requirement_people FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission(public.requirement_chapter(requirement_id), 'manage_requirements'));
CREATE POLICY requirement_records_select ON public.requirement_records FOR SELECT TO authenticated
  USING ((user_id = auth.uid() AND public.in_chapter(public.requirement_chapter(requirement_id))) OR public.has_permission(public.requirement_chapter(requirement_id), 'manage_requirements'));
CREATE POLICY requirement_records_insert ON public.requirement_records FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.has_permission(public.requirement_chapter(requirement_id), 'manage_requirements')
    AND public.is_chapter_member(user_id, public.requirement_chapter(requirement_id)));
CREATE POLICY requirement_records_delete ON public.requirement_records FOR DELETE TO authenticated
  USING (public.has_permission(public.requirement_chapter(requirement_id), 'manage_requirements'));

CREATE FUNCTION public.audit_requirement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _row jsonb := to_jsonb(CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END);
  _chapter uuid := CASE WHEN TG_TABLE_NAME = 'requirements' THEN (_row->>'chapter_id')::uuid ELSE public.requirement_chapter((_row->>'requirement_id')::uuid) END;
BEGIN
  -- Skipped when the chapter or the whole requirement is what was removed.
  IF EXISTS (SELECT 1 FROM public.chapters WHERE id = _chapter) THEN
    PERFORM public.audit(_chapter, CASE TG_TABLE_NAME WHEN 'requirements' THEN 'requirement_' ELSE 'requirement_record_' END || lower(TG_OP),
      CASE TG_TABLE_NAME WHEN 'requirements' THEN 'requirement' ELSE 'member' END, coalesce(_row->>'user_id', _row->>'id'),
      jsonb_strip_nulls(jsonb_build_object('requirement_id', coalesce(_row->>'requirement_id', _row->>'id'), 'title', _row->'title', 'kind', _row->'kind',
        'amount', _row->'amount', 'due', coalesce(_row->'new_due_at', _row->'due_at'), 'note', _row->'note')));
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER audit_requirement AFTER INSERT OR UPDATE OR DELETE ON public.requirements FOR EACH ROW EXECUTE FUNCTION public.audit_requirement();
CREATE TRIGGER audit_requirement_record AFTER INSERT OR DELETE ON public.requirement_records FOR EACH ROW EXECUTE FUNCTION public.audit_requirement();

-- ---------------------------------------------------------------------------
-- Reminders, each sent once per deadline
-- ---------------------------------------------------------------------------
CREATE TABLE public.reminders_sent (
  kind text NOT NULL, ref uuid NOT NULL, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, due_at timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (kind, ref, user_id, due_at)
);
CREATE INDEX idx_reminders_sent_user ON public.reminders_sent(user_id);
ALTER TABLE public.reminders_sent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reminders_sent FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.send_reminders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _n integer;
BEGIN
  DELETE FROM public.reminders_sent WHERE sent_at < now() - interval '180 days';
  WITH found AS (
    SELECT CASE WHEN t.due_date > now() THEN 'task_due' ELSE 'task_overdue' END AS kind, t.id AS ref, t.assigned_to AS user_id, t.due_date AS due_at, t.chapter_id,
      CASE WHEN t.due_date > now() THEN 'Task due soon' ELSE 'Task overdue' END AS title, t.title AS message, 'task' AS type, '/tasks/' || t.id AS link
    FROM public.tasks t WHERE t.status <> 'completed' AND t.assigned_to IS NOT NULL AND t.due_date BETWEEN now() - interval '24 hours' AND now() + interval '24 hours'
      AND t.created_at < now() - interval '1 hour'
    UNION ALL
    SELECT CASE WHEN s.due_at <= now() + interval '24 hours' THEN 'requirement_day' ELSE 'requirement_week' END, r.id, s.user_id, s.due_at, r.chapter_id,
      'Requirement due ' || CASE WHEN s.due_at <= now() + interval '24 hours' THEN 'soon' ELSE 'this week' END, r.title, 'task', '/requirements'
    FROM public.chapters c CROSS JOIN LATERAL public.requirement_standing(c.id) s JOIN public.requirements r ON r.id = s.requirement_id
    WHERE c.status = 'active' AND s.status = 'open' AND s.due_at <= now() + interval '7 days' AND r.created_at < now() - interval '12 hours'
    UNION ALL
    SELECT CASE WHEN e.start_time <= now() + interval '1 hour' THEN 'event_hour' ELSE 'event_day' END, e.id, m.user_id, e.start_time, e.chapter_id,
      CASE WHEN e.start_time <= now() + interval '1 hour' THEN 'Starting soon' ELSE 'Coming up' END || ': ' || e.title,
      to_char(e.start_time AT TIME ZONE coalesce(e.timezone, c.timezone), 'Dy at FMHH12:MI AM') || coalesce(', ' || nullif(btrim(e.location), ''), ''), 'event', '/events/' || e.id
    FROM public.events e JOIN public.chapters c ON c.id = e.chapter_id AND c.status = 'active'
    JOIN public.chapter_memberships m ON m.chapter_id = e.chapter_id AND m.status = 'active'
    LEFT JOIN public.rsvps v ON v.event_id = e.id AND v.user_id = m.user_id
    WHERE e.status = 'scheduled' AND e.start_time BETWEEN now() AND now() + interval '24 hours' AND e.created_at < now() - interval '3 hours'
      AND coalesce(v.status, '') <> 'not_going' AND (v.status = 'going' OR (e.start_time > now() + interval '1 hour'
        AND (v.status = 'maybe' OR (e.attendance_required AND public.expected_at(m.user_id, m.role, e.audience, e.committee_id)))))
  ), wanted AS (
    SELECT f.* FROM found f JOIN public.chapters c ON c.id = f.chapter_id
    -- Only an event about to start is worth a message outside the day.
    WHERE (f.kind = 'event_hour' OR extract(hour FROM now() AT TIME ZONE c.timezone) BETWEEN 9 AND 20) AND public.is_chapter_member(f.user_id, f.chapter_id)
  ), fresh AS (
    INSERT INTO public.reminders_sent (kind, ref, user_id, due_at) SELECT kind, ref, user_id, due_at FROM wanted ON CONFLICT DO NOTHING RETURNING *
  )
  INSERT INTO public.notifications (user_id, title, message, type, link)
  SELECT w.user_id, left(w.title, 200), left(w.message, 500), w.type, w.link FROM wanted w JOIN fresh f USING (kind, ref, user_id, due_at);
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n;
END $$;

DO $$
DECLARE f regprocedure;
  client constant text[] := ARRAY['manages_task','works_on_task','can_upload_task_file','requirement_chapter','requirement_progress','save_requirement'];
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (client ||
    ARRAY['check_task','task_changed','task_file_added','requirement_applies','requirement_standing','audit_requirement','send_reminders']) LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY (client) LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE $c$SELECT cron.schedule('send-reminders', '*/15 * * * *', 'SELECT public.send_reminders()')$c$;
  END IF;
END $$;
