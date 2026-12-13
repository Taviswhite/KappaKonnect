-- Task/event authorization gaps and the missing violations table.
--
-- * tasks had no DELETE policy: the UI reported "Task deleted" while RLS
--   silently deleted nothing.
-- * tasks/events INSERT did not pin created_by, so a user could attribute a
--   task or event to someone else.
-- * The Admin Panel's Violations tab queries public.violations, which was
--   defined only in an untimestamped file and does not exist live.

DROP POLICY IF EXISTS "Authenticated users can create tasks" ON public.tasks;
CREATE POLICY "Authenticated users can create tasks"
  ON public.tasks FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Creators and officers can delete tasks" ON public.tasks;
CREATE POLICY "Creators and officers can delete tasks"
  ON public.tasks FOR DELETE
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  );

CREATE OR REPLACE FUNCTION public.tasks_protect_creator()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Task creator cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tasks_protect_creator() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tasks_protect_creator ON public.tasks;
CREATE TRIGGER tasks_protect_creator
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.tasks_protect_creator();

DROP POLICY IF EXISTS "E-Board and admins can create events" ON public.events;
CREATE POLICY "E-Board and admins can create events"
  ON public.events FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'e_board'::public.app_role)
      OR public.has_role(auth.uid(), 'committee_chairman'::public.app_role)
    )
  );

DROP POLICY IF EXISTS "E-Board and admins can update events" ON public.events;
CREATE POLICY "E-Board and admins can update events"
  ON public.events FOR UPDATE
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
    OR created_by = auth.uid()
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
    OR created_by = auth.uid()
  );

ALTER TABLE public.events
  ADD CONSTRAINT events_end_after_start CHECK (end_time IS NULL OR end_time >= start_time) NOT VALID;

CREATE TABLE IF NOT EXISTS public.violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  violation_type text NOT NULL CHECK (char_length(violation_type) BETWEEN 1 AND 200),
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON COLUMN public.violations.user_id IS
  'Intentionally not a foreign key: violation history is retained if the member''s account is deleted.';

CREATE INDEX IF NOT EXISTS idx_violations_user_id ON public.violations (user_id);
CREATE INDEX IF NOT EXISTS idx_violations_created_at ON public.violations (created_at DESC);

ALTER TABLE public.violations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins and e_board can manage violations" ON public.violations;
CREATE POLICY "Admins and e_board can manage violations"
  ON public.violations FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  );

REVOKE ALL ON public.violations FROM anon;
