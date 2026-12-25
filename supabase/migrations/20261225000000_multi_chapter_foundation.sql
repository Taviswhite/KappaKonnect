-- ============================================
-- MULTI-CHAPTER FOUNDATION
-- ============================================
-- Introduces real multi-tenancy: chapters, chapter_memberships, secure
-- join-code onboarding, and chapter scoping on core content tables.
--
-- Backward compatibility strategy: every existing single-chapter row is
-- backfilled into one "default" chapter, and the new chapter_id columns
-- get a DEFAULT pointing at that chapter. Existing insert code paths that
-- don't yet pass chapter_id keep working unchanged until the frontend is
-- updated to pass real chapter context (tracked as follow-up work).
-- ============================================

-- ============================================
-- TABLES
-- ============================================

CREATE TABLE IF NOT EXISTS public.chapters (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    name text NOT NULL,
    greek_letters text,
    university text,
    location text,
    description text,
    founded_year integer,
    logo_url text,
    crest_url text,
    cover_image_url text,
    join_code text NOT NULL UNIQUE,
    join_code_rotated_at timestamptz DEFAULT now() NOT NULL,
    join_requires_approval boolean DEFAULT false NOT NULL,
    status text DEFAULT 'active' NOT NULL CHECK (status IN ('active', 'suspended', 'archived')),
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.chapter_memberships (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role public.app_role DEFAULT 'member'::public.app_role NOT NULL,
    status text DEFAULT 'active' NOT NULL CHECK (status IN ('active', 'pending', 'suspended')),
    is_primary boolean DEFAULT true NOT NULL,
    joined_at timestamptz DEFAULT now() NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    UNIQUE(chapter_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_chapter_memberships_user_id ON public.chapter_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_chapter_memberships_chapter_id ON public.chapter_memberships(chapter_id);
CREATE INDEX IF NOT EXISTS idx_chapters_join_code ON public.chapters(join_code);

DROP TRIGGER IF EXISTS update_chapters_updated_at ON public.chapters;
CREATE TRIGGER update_chapters_updated_at
    BEFORE UPDATE ON public.chapters
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_chapter_memberships_updated_at ON public.chapter_memberships;
CREATE TRIGGER update_chapter_memberships_updated_at
    BEFORE UPDATE ON public.chapter_memberships
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

CREATE OR REPLACE FUNCTION public.generate_chapter_join_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O/1/I to avoid ambiguity
  code text;
  i integer;
BEGIN
  LOOP
    code := '';
    FOR i IN 1..8 LOOP
      code := code || substr(alphabet, (floor(random() * length(alphabet)) + 1)::int, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.chapters WHERE join_code = code);
  END LOOP;
  RETURN code;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_chapter_member(_user_id uuid, _chapter_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chapter_memberships
    WHERE user_id = _user_id AND chapter_id = _chapter_id AND status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION public.has_chapter_role(_user_id uuid, _chapter_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chapter_memberships
    WHERE user_id = _user_id AND chapter_id = _chapter_id AND role = _role AND status = 'active'
  )
$$;

-- Auto-generate a join code and seed the creator's admin membership.
CREATE OR REPLACE FUNCTION public.handle_new_chapter()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.join_code IS NULL OR NEW.join_code = '' THEN
    NEW.join_code := public.generate_chapter_join_code();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS before_chapter_insert ON public.chapters;
CREATE TRIGGER before_chapter_insert
    BEFORE INSERT ON public.chapters
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_chapter();

CREATE OR REPLACE FUNCTION public.handle_new_chapter_membership_seed()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    INSERT INTO public.chapter_memberships (chapter_id, user_id, role, status)
    VALUES (NEW.id, NEW.created_by, 'admin', 'active')
    ON CONFLICT (chapter_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS after_chapter_insert ON public.chapters;
CREATE TRIGGER after_chapter_insert
    AFTER INSERT ON public.chapters
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_chapter_membership_seed();

-- Join a chapter via its join code. Returns the chapter id on success.
CREATE OR REPLACE FUNCTION public.join_chapter_with_code(_join_code text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _chapter public.chapters%ROWTYPE;
  _status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO _chapter FROM public.chapters
  WHERE join_code = upper(trim(_join_code)) AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or inactive join code';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.chapter_memberships
    WHERE chapter_id = _chapter.id AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Already a member of this chapter';
  END IF;

  _status := CASE WHEN _chapter.join_requires_approval THEN 'pending' ELSE 'active' END;

  INSERT INTO public.chapter_memberships (chapter_id, user_id, role, status, is_primary)
  VALUES (
    _chapter.id,
    auth.uid(),
    'member',
    _status,
    NOT EXISTS (SELECT 1 FROM public.chapter_memberships WHERE user_id = auth.uid())
  );

  RETURN _chapter.id;
END;
$$;

-- Rotate a chapter's join code. Restricted to that chapter's admins.
CREATE OR REPLACE FUNCTION public.rotate_chapter_join_code(_chapter_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _new_code text;
BEGIN
  IF NOT public.has_chapter_role(auth.uid(), _chapter_id, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Not authorized to rotate this chapter''s join code';
  END IF;

  _new_code := public.generate_chapter_join_code();

  UPDATE public.chapters
  SET join_code = _new_code, join_code_rotated_at = now()
  WHERE id = _chapter_id;

  RETURN _new_code;
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_chapter_with_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rotate_chapter_join_code(uuid) TO authenticated;

-- Compatibility bridge: today there is exactly one chapter, and the
-- existing admin UI (EditUserRoleDialog) still edits the legacy global
-- public.user_roles table, as does handle_new_user() on signup. Keep that
-- as the single source of truth for now and mirror every change into
-- chapter_memberships for the default chapter, so existing role-management
-- flows keep working unchanged while chapter-scoped RLS enforces on
-- chapter_memberships.role. Multi-chapter role editing (Part 12) will
-- introduce chapter-aware admin UI that writes chapter_memberships
-- directly; this bridge can then be narrowed to new-signup handling only.
CREATE OR REPLACE FUNCTION public.sync_default_chapter_role()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _default_chapter_id uuid;
BEGIN
  SELECT id INTO _default_chapter_id FROM public.chapters WHERE settings->>'is_default' = 'true' LIMIT 1;
  IF _default_chapter_id IS NOT NULL THEN
    INSERT INTO public.chapter_memberships (chapter_id, user_id, role, status)
    VALUES (_default_chapter_id, NEW.user_id, NEW.role, 'active')
    ON CONFLICT (chapter_id, user_id) DO UPDATE SET role = EXCLUDED.role;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_user_roles_to_default_chapter ON public.user_roles;
CREATE TRIGGER sync_user_roles_to_default_chapter
    AFTER INSERT OR UPDATE OF role ON public.user_roles
    FOR EACH ROW EXECUTE FUNCTION public.sync_default_chapter_role();

-- ============================================
-- BACKFILL: create the default chapter from existing single-tenant data
-- ============================================

DO $$
DECLARE
  _default_chapter_id uuid;
  _chapter_name text := 'Kappa Alpha Psi';
  _charter_year integer;
  _semester text;
  _attendance_threshold_pct integer;
  _dues_amount_cents integer;
  _creator uuid;
BEGIN
  -- Idempotency guard: skip backfill if a default chapter already exists.
  IF EXISTS (SELECT 1 FROM public.chapters WHERE settings->>'is_default' = 'true') THEN
    RETURN;
  END IF;

  -- chapter_settings lives in a legacy (non-timestamp-prefixed) migration
  -- file whose replay order relative to this one isn't guaranteed; guard
  -- the read (and avoid referencing its type) so this backfill works
  -- whichever order they run in.
  IF to_regclass('public.chapter_settings') IS NOT NULL THEN
    EXECUTE 'SELECT chapter_name, charter_year, semester, attendance_threshold_pct, dues_amount_cents FROM public.chapter_settings LIMIT 1'
      INTO _chapter_name, _charter_year, _semester, _attendance_threshold_pct, _dues_amount_cents;
    _chapter_name := COALESCE(_chapter_name, 'Kappa Alpha Psi');
  END IF;
  SELECT user_id INTO _creator FROM public.user_roles WHERE role = 'admin' LIMIT 1;

  INSERT INTO public.chapters (
    name, university, founded_year, status, settings, created_by
  ) VALUES (
    _chapter_name,
    NULL,
    _charter_year,
    'active',
    jsonb_build_object(
      'is_default', true,
      'semester', _semester,
      'attendance_threshold_pct', _attendance_threshold_pct,
      'dues_amount_cents', _dues_amount_cents
    ),
    _creator
  )
  RETURNING id INTO _default_chapter_id;

  -- Backfill memberships: one row per user, highest-ranked existing role wins.
  INSERT INTO public.chapter_memberships (chapter_id, user_id, role, status, is_primary)
  SELECT _default_chapter_id, ranked.user_id, ranked.role, 'active', true
  FROM (
    SELECT DISTINCT ON (user_id) user_id, role
    FROM public.user_roles
    ORDER BY user_id,
      CASE role
        WHEN 'admin' THEN 1
        WHEN 'e_board' THEN 2
        WHEN 'committee_chairman' THEN 3
        WHEN 'member' THEN 4
        WHEN 'alumni' THEN 5
        ELSE 6
      END
  ) ranked
  ON CONFLICT (chapter_id, user_id) DO NOTHING;

  -- Add chapter_id to the core content tables that are guaranteed to exist
  -- at this point in the migration history, backfilled + defaulted to the
  -- default chapter so existing insert code paths keep working.
  ALTER TABLE public.events ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters(id);
  ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters(id);
  ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters(id);
  ALTER TABLE public.document_folders ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters(id);

  UPDATE public.events SET chapter_id = _default_chapter_id WHERE chapter_id IS NULL;
  UPDATE public.tasks SET chapter_id = _default_chapter_id WHERE chapter_id IS NULL;
  UPDATE public.documents SET chapter_id = _default_chapter_id WHERE chapter_id IS NULL;
  UPDATE public.document_folders SET chapter_id = _default_chapter_id WHERE chapter_id IS NULL;

  EXECUTE format('ALTER TABLE public.events ALTER COLUMN chapter_id SET DEFAULT %L', _default_chapter_id);
  EXECUTE format('ALTER TABLE public.tasks ALTER COLUMN chapter_id SET DEFAULT %L', _default_chapter_id);
  EXECUTE format('ALTER TABLE public.documents ALTER COLUMN chapter_id SET DEFAULT %L', _default_chapter_id);
  EXECUTE format('ALTER TABLE public.document_folders ALTER COLUMN chapter_id SET DEFAULT %L', _default_chapter_id);

  ALTER TABLE public.events ALTER COLUMN chapter_id SET NOT NULL;
  ALTER TABLE public.tasks ALTER COLUMN chapter_id SET NOT NULL;
  ALTER TABLE public.documents ALTER COLUMN chapter_id SET NOT NULL;
  ALTER TABLE public.document_folders ALTER COLUMN chapter_id SET NOT NULL;

  -- alumni, violations and member_notes come solely from legacy
  -- (non-timestamp-prefixed) migration files whose replay order relative
  -- to this one is not guaranteed (see MIGRATION_RECONCILIATION.md). Guard
  -- every statement touching them so this migration is correct whichever
  -- order they land in, including a from-scratch replay where they don't
  -- exist yet at all.
  --
  -- alumni intentionally gets chapter_id backfilled here but NOT new RLS
  -- policies: its real live policies (and documents') are more complex
  -- than the names in this repo's older migration files suggest (verified
  -- by inspecting pg_policies directly), and must be extended with a
  -- chapter check, not replaced. That is tracked as explicit follow-up
  -- work rather than risked here.
  IF to_regclass('public.alumni') IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.alumni ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters(id)');
    EXECUTE format('UPDATE public.alumni SET chapter_id = %L WHERE chapter_id IS NULL', _default_chapter_id);
    EXECUTE format('ALTER TABLE public.alumni ALTER COLUMN chapter_id SET DEFAULT %L', _default_chapter_id);
    EXECUTE 'ALTER TABLE public.alumni ALTER COLUMN chapter_id SET NOT NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_alumni_chapter_id ON public.alumni(chapter_id)';
  END IF;

  IF to_regclass('public.violations') IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.violations ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters(id)');
    EXECUTE format('UPDATE public.violations SET chapter_id = %L WHERE chapter_id IS NULL', _default_chapter_id);
    EXECUTE format('ALTER TABLE public.violations ALTER COLUMN chapter_id SET DEFAULT %L', _default_chapter_id);
    EXECUTE 'ALTER TABLE public.violations ALTER COLUMN chapter_id SET NOT NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_violations_chapter_id ON public.violations(chapter_id)';
    EXECUTE 'DROP POLICY IF EXISTS "Admins and e_board can manage violations" ON public.violations';
    EXECUTE $pol$CREATE POLICY "Admins and e_board can manage violations" ON public.violations FOR ALL TO authenticated USING (
      public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role) OR public.has_chapter_role(auth.uid(), chapter_id, 'e_board'::public.app_role)
    ) WITH CHECK (
      public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role) OR public.has_chapter_role(auth.uid(), chapter_id, 'e_board'::public.app_role)
    )$pol$;
  END IF;

  IF to_regclass('public.member_notes') IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.member_notes ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters(id)');
    EXECUTE format('UPDATE public.member_notes SET chapter_id = %L WHERE chapter_id IS NULL', _default_chapter_id);
    EXECUTE format('ALTER TABLE public.member_notes ALTER COLUMN chapter_id SET DEFAULT %L', _default_chapter_id);
    EXECUTE 'ALTER TABLE public.member_notes ALTER COLUMN chapter_id SET NOT NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_member_notes_chapter_id ON public.member_notes(chapter_id)';
    EXECUTE 'DROP POLICY IF EXISTS "Admins and e_board can manage member_notes" ON public.member_notes';
    EXECUTE $pol$CREATE POLICY "Admins and e_board can manage member_notes" ON public.member_notes FOR ALL TO authenticated USING (
      public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role) OR public.has_chapter_role(auth.uid(), chapter_id, 'e_board'::public.app_role)
    ) WITH CHECK (
      public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role) OR public.has_chapter_role(auth.uid(), chapter_id, 'e_board'::public.app_role)
    )$pol$;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_events_chapter_id ON public.events(chapter_id);
CREATE INDEX IF NOT EXISTS idx_tasks_chapter_id ON public.tasks(chapter_id);
CREATE INDEX IF NOT EXISTS idx_documents_chapter_id ON public.documents(chapter_id);
CREATE INDEX IF NOT EXISTS idx_document_folders_chapter_id ON public.document_folders(chapter_id);

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================

ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view their own chapters" ON public.chapters;
CREATE POLICY "Members can view their own chapters"
    ON public.chapters FOR SELECT
    TO authenticated
    USING (public.is_chapter_member(auth.uid(), id));

DROP POLICY IF EXISTS "Authenticated users can create a chapter" ON public.chapters;
CREATE POLICY "Authenticated users can create a chapter"
    ON public.chapters FOR INSERT
    TO authenticated
    WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Chapter admins can update their chapter" ON public.chapters;
CREATE POLICY "Chapter admins can update their chapter"
    ON public.chapters FOR UPDATE
    TO authenticated
    USING (public.has_chapter_role(auth.uid(), id, 'admin'::public.app_role));

DROP POLICY IF EXISTS "Users can view their own chapter memberships" ON public.chapter_memberships;
CREATE POLICY "Users can view their own chapter memberships"
    ON public.chapter_memberships FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role)
        OR public.has_chapter_role(auth.uid(), chapter_id, 'e_board'::public.app_role)
    );

DROP POLICY IF EXISTS "Chapter admins manage memberships" ON public.chapter_memberships;
CREATE POLICY "Chapter admins manage memberships"
    ON public.chapter_memberships FOR UPDATE
    TO authenticated
    USING (public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role));

DROP POLICY IF EXISTS "Chapter admins remove memberships" ON public.chapter_memberships;
CREATE POLICY "Chapter admins remove memberships"
    ON public.chapter_memberships FOR DELETE
    TO authenticated
    USING (public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role));

-- Retrofit chapter scoping onto core content tables (additive: everyone is
-- currently a member of the single default chapter, so this is a no-op in
-- behavior today, while enforcing real isolation once a second chapter exists).

DROP POLICY IF EXISTS "Members can view events" ON public.events;
CREATE POLICY "Members can view events"
    ON public.events FOR SELECT
    TO authenticated
    USING (public.is_chapter_member(auth.uid(), chapter_id));

-- NOTE: this is the actual live policy name and logic (verified against
-- pg_policies, not just migration-file text, which is inconsistent across
-- this repo's history) -- preserve the created_by attribution check while
-- adding the chapter membership requirement.
DROP POLICY IF EXISTS "E-Board and admins can create events" ON public.events;
CREATE POLICY "E-Board and admins can create events"
    ON public.events FOR INSERT
    TO authenticated
    WITH CHECK (
        created_by = auth.uid()
        AND public.is_chapter_member(auth.uid(), chapter_id)
        AND (
            public.has_chapter_role(auth.uid(), chapter_id, 'admin'::public.app_role)
            OR public.has_chapter_role(auth.uid(), chapter_id, 'e_board'::public.app_role)
            OR public.has_chapter_role(auth.uid(), chapter_id, 'committee_chairman'::public.app_role)
        )
    );

DROP POLICY IF EXISTS "Authenticated users can view tasks" ON public.tasks;
CREATE POLICY "Authenticated users can view tasks"
    ON public.tasks FOR SELECT
    TO authenticated
    USING (public.is_chapter_member(auth.uid(), chapter_id));

-- Real live policy name is "Authenticated users can create tasks" (verified
-- against pg_policies); preserve its created_by attribution check.
DROP POLICY IF EXISTS "Authenticated users can create tasks" ON public.tasks;
CREATE POLICY "Authenticated users can create tasks"
    ON public.tasks FOR INSERT
    TO authenticated
    WITH CHECK (created_by = auth.uid() AND public.is_chapter_member(auth.uid(), chapter_id));

-- documents (and its storage-object policies) have a more intricate
-- visibility/sharing model than this migration should risk touching
-- blind; chapter_id is backfilled above for future use, but the RLS
-- extension is deliberate follow-up work, not done here.
--
-- alumni, violations, member_notes chapter-scoped policies (where safe to
-- add) are created conditionally above, guarded for migration-order safety.
