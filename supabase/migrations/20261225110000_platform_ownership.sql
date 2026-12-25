-- One platform owner, one authoritative record per real-world chapter.
-- The owner row itself is deployment data and is inserted out of band.

CREATE TABLE public.platform_owners (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX platform_owners_only_one ON public.platform_owners ((true));
ALTER TABLE public.platform_owners ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_owners FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.is_platform_owner()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = auth.uid()) $$;

CREATE FUNCTION public.require_platform_owner()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_platform_owner() THEN
    RAISE EXCEPTION 'Only the platform owner can do this' USING ERRCODE = '42501';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Canonical identity
-- ---------------------------------------------------------------------------

-- "Ξ", "XI Chapter" and "The Xi chapter of Kappa Alpha Psi" all become "xi".
CREATE FUNCTION public.chapter_identity_key(_value text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $$
DECLARE
  names constant text[] := ARRAY['alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa',
    'lambda','mu','nu','xi','omicron','pi','rho','sigma','tau','upsilon','phi','chi','psi','omega'];
  upper_letters constant text := 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ';
  lower_letters constant text := 'αβγδεζηθικλμνξοπρστυφχψω';
  t text := regexp_replace(normalize(coalesce(_value, ''), NFKD), '[\u0300-\u036f]', '', 'g');
  stripped text;
BEGIN
  t := replace(t, 'ς', 'σ');
  FOR i IN 1..24 LOOP
    t := replace(replace(t, substr(upper_letters, i, 1), ' ' || names[i] || ' '), substr(lower_letters, i, 1), ' ' || names[i] || ' ');
  END LOOP;
  t := lower(replace(t, '&', ' and '));
  t := regexp_replace(t, '[.''’]', '', 'g');
  t := btrim(regexp_replace(t, '[^a-z0-9]+', ' ', 'g'));
  t := regexp_replace(t, '\muniv\M', 'university', 'g');
  t := regexp_replace(t, '\m(alum|alums|alumnus)\M', 'alumni', 'g');
  stripped := regexp_replace(t, '\m(kappa alpha psi|kapsi)\M', ' ', 'g');
  stripped := regexp_replace(stripped, '\m(chapter|the|fraternity|incorporated|inc|of)\M', ' ', 'g');
  stripped := replace(stripped, ' ', '');
  -- A value that is only the fraternity's name keeps its full form.
  RETURN CASE WHEN stripped = '' THEN replace(t, ' ', '') ELSE stripped END;
END $$;

CREATE FUNCTION public.edit_distance(_a text, _b text)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $$
DECLARE
  prev integer[];
  cur integer[];
BEGIN
  SELECT array_agg(g ORDER BY g) INTO prev FROM generate_series(0, length(_b)) g;
  FOR i IN 1..length(_a) LOOP
    cur := ARRAY[i];
    FOR j IN 1..length(_b) LOOP
      cur := cur || least(cur[j] + 1, prev[j + 1] + 1,
        prev[j] + CASE WHEN substr(_a, i, 1) = substr(_b, j, 1) THEN 0 ELSE 1 END);
    END LOOP;
    prev := cur;
  END LOOP;
  RETURN prev[length(_b) + 1];
END $$;

ALTER TABLE public.chapters
  ADD COLUMN chapter_type text NOT NULL DEFAULT 'undergraduate' CHECK (chapter_type IN ('undergraduate', 'alumni'));

-- Every name, Greek form, former name, alias and home university a chapter
-- owns. The primary key is what makes duplicates impossible for any caller.
CREATE TABLE public.chapter_identities (
  kind text NOT NULL CHECK (kind IN ('name', 'university')),
  key text NOT NULL CHECK (key <> ''),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, key)
);
CREATE INDEX idx_chapter_identities_chapter ON public.chapter_identities(chapter_id);
ALTER TABLE public.chapter_identities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chapter_identities FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.claim_chapter_identity(_chapter_id uuid, _kind text, _label text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _key text := public.chapter_identity_key(_label);
  _holder uuid;
BEGIN
  IF _key = '' THEN
    RAISE EXCEPTION 'Enter a name with letters or numbers' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.chapter_identities (kind, key, chapter_id, label)
  VALUES (_kind, _key, _chapter_id, btrim(_label)) ON CONFLICT (kind, key) DO NOTHING;
  SELECT chapter_id INTO _holder FROM public.chapter_identities WHERE kind = _kind AND key = _key;
  IF _holder IS DISTINCT FROM _chapter_id THEN
    RAISE EXCEPTION 'A chapter with this % already exists', _kind USING ERRCODE = '23505';
  END IF;
END $$;

-- Runs for every write path, so even direct inserts cannot skip the check.
-- Former names stay claimed; a corrected university releases the old one.
CREATE FUNCTION public.sync_chapter_identity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.university IS DISTINCT FROM OLD.university OR NEW.chapter_type <> OLD.chapter_type) THEN
    DELETE FROM public.chapter_identities
    WHERE chapter_id = NEW.id AND kind = 'university' AND key = public.chapter_identity_key(OLD.university);
  END IF;
  PERFORM public.claim_chapter_identity(NEW.id, 'name', NEW.name);
  IF btrim(coalesce(NEW.greek_letters, '')) <> '' THEN
    PERFORM public.claim_chapter_identity(NEW.id, 'name', NEW.greek_letters);
  END IF;
  IF NEW.chapter_type = 'undergraduate' AND btrim(coalesce(NEW.university, '')) <> '' THEN
    PERFORM public.claim_chapter_identity(NEW.id, 'university', NEW.university);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER sync_chapter_identity
  AFTER INSERT OR UPDATE OF name, greek_letters, university, chapter_type ON public.chapters
  FOR EACH ROW EXECUTE FUNCTION public.sync_chapter_identity();

SELECT public.claim_chapter_identity(id, 'name', name) FROM public.chapters;

-- Chapter admins keep presentation fields; identity belongs to the owner.
REVOKE UPDATE (name, greek_letters, university) ON public.chapters FROM authenticated;
GRANT SELECT (chapter_type) ON public.chapters TO authenticated;

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------

ALTER TABLE public.audit_log ADD COLUMN chapter_id uuid REFERENCES public.chapters(id) ON DELETE SET NULL;
UPDATE public.audit_log SET chapter_id = (SELECT id FROM public.chapters WHERE settings->>'is_default' = 'true');

CREATE FUNCTION public.audit_chapter_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _old jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}' END;
  _changed text[];
  _action text;
BEGIN
  SELECT array_agg(n.key ORDER BY n.key) INTO _changed
  FROM jsonb_each(to_jsonb(NEW)) n
  WHERE n.value IS DISTINCT FROM _old->n.key AND n.key <> 'updated_at';
  IF TG_OP = 'UPDATE' AND _changed IS NULL THEN RETURN NULL; END IF;
  _action := CASE
    WHEN TG_OP = 'INSERT' THEN 'chapter_created'
    WHEN NEW.status <> OLD.status AND NEW.status = 'active' THEN 'chapter_activated'
    WHEN NEW.status <> OLD.status THEN 'chapter_deactivated'
    WHEN NEW.join_code <> OLD.join_code THEN 'chapter_join_code_rotated'
    ELSE 'chapter_updated' END;
  INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source, chapter_id)
  VALUES (auth.uid(), _action, 'chapters', NEW.id::text,
    jsonb_strip_nulls(jsonb_build_object('name', NEW.name, 'status', NEW.status, 'previous_name', _old->'name',
      'fields', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(_changed) END)), 'system', NEW.id);
  RETURN NULL;
END $$;
CREATE TRIGGER audit_chapter_change AFTER INSERT OR UPDATE ON public.chapters
  FOR EACH ROW EXECUTE FUNCTION public.audit_chapter_change();

CREATE FUNCTION public.audit_platform_owner_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, source)
  VALUES (auth.uid(), 'platform_owner_' || lower(TG_OP), 'platform_owners',
    CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END::text, 'system');
  RETURN NULL;
END $$;
CREATE TRIGGER audit_platform_owner_change AFTER INSERT OR UPDATE OR DELETE ON public.platform_owners
  FOR EACH ROW EXECUTE FUNCTION public.audit_platform_owner_change();

CREATE FUNCTION public.audit_membership_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _row public.chapter_memberships := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.role = OLD.role AND NEW.status = OLD.status THEN RETURN NULL; END IF;
  -- Skipped while the chapter or account itself is being deleted.
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.chapters WHERE id = OLD.chapter_id) THEN RETURN NULL; END IF;
  INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source, chapter_id)
  VALUES (auth.uid(), 'membership_' || CASE TG_OP WHEN 'INSERT' THEN 'added' WHEN 'UPDATE' THEN 'changed' ELSE 'removed' END,
    'chapter_memberships', _row.user_id::text,
    jsonb_strip_nulls(jsonb_build_object('role', _row.role, 'status', _row.status,
      'previous_role', CASE WHEN TG_OP = 'UPDATE' THEN OLD.role END,
      'previous_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END)), 'system', _row.chapter_id);
  RETURN NULL;
END $$;
CREATE TRIGGER audit_membership_change AFTER INSERT OR UPDATE OR DELETE ON public.chapter_memberships
  FOR EACH ROW EXECUTE FUNCTION public.audit_membership_change();

-- ---------------------------------------------------------------------------
-- Owner operations
-- ---------------------------------------------------------------------------

-- status: created | exists | similar. "similar" needs _confirm_distinct.
CREATE FUNCTION public.create_chapter(
  _name text,
  _chapter_type text,
  _university text DEFAULT NULL,
  _location text DEFAULT NULL,
  _confirm_distinct boolean DEFAULT false
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _key text := public.chapter_identity_key(_name);
  _uni_key text := CASE WHEN _chapter_type = 'undergraduate' THEN public.chapter_identity_key(_university) ELSE '' END;
  _match public.chapters%ROWTYPE;
  _id uuid;
BEGIN
  PERFORM public.require_platform_owner();
  IF char_length(btrim(coalesce(_name, ''))) NOT BETWEEN 1 AND 120 OR _key IN ('', 'kappaalphapsi', 'kapsi') THEN
    RAISE EXCEPTION 'Enter the chapter''s own name, such as "Xi"' USING ERRCODE = '22023';
  END IF;
  IF _chapter_type = 'undergraduate' AND _uni_key = '' THEN
    RAISE EXCEPTION 'Undergraduate chapters need a university' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('create_chapter'));

  SELECT c.* INTO _match FROM public.chapter_identities i JOIN public.chapters c ON c.id = i.chapter_id
  WHERE (i.kind = 'name' AND i.key = _key) OR (i.kind = 'university' AND i.key = _uni_key)
  ORDER BY i.kind LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('status', 'exists', 'chapter_id', _match.id, 'name', _match.name);
  END IF;

  IF NOT coalesce(_confirm_distinct, false) THEN
    SELECT c.* INTO _match FROM public.chapter_identities i JOIN public.chapters c ON c.id = i.chapter_id
    WHERE (i.kind = 'name' AND least(length(i.key), length(_key)) >= 7 AND public.edit_distance(i.key, _key) <= 2)
       OR (i.kind = 'university' AND _uni_key <> '' AND (
            public.edit_distance(i.key, _uni_key) <= 2
            OR regexp_replace(i.key, '(university|college)', '', 'g') = regexp_replace(_uni_key, '(university|college)', '', 'g')))
    LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('status', 'similar', 'chapter_id', _match.id, 'name', _match.name);
    END IF;
  END IF;

  INSERT INTO public.chapters (name, chapter_type, university, location, created_by)
  VALUES (btrim(_name), _chapter_type, nullif(btrim(_university), ''), nullif(btrim(_location), ''), auth.uid())
  RETURNING id INTO _id;
  RETURN jsonb_build_object('status', 'created', 'chapter_id', _id, 'name', btrim(_name));
END $$;

CREATE FUNCTION public.update_chapter_identity(
  _chapter_id uuid, _name text, _chapter_type text, _university text DEFAULT NULL, _location text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.require_platform_owner();
  IF _chapter_type = 'undergraduate' AND public.chapter_identity_key(_university) = '' THEN
    RAISE EXCEPTION 'Undergraduate chapters need a university' USING ERRCODE = '22023';
  END IF;
  UPDATE public.chapters SET name = btrim(_name), chapter_type = _chapter_type,
    university = nullif(btrim(_university), ''), location = nullif(btrim(_location), ''), updated_at = now()
  WHERE id = _chapter_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Chapter not found' USING ERRCODE = 'P0002'; END IF;
END $$;

CREATE FUNCTION public.set_chapter_status(_chapter_id uuid, _status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.require_platform_owner();
  UPDATE public.chapters SET status = _status, updated_at = now() WHERE id = _chapter_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Chapter not found' USING ERRCODE = 'P0002'; END IF;
END $$;

CREATE FUNCTION public.add_chapter_alias(_chapter_id uuid, _alias text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.require_platform_owner();
  PERFORM public.claim_chapter_identity(_chapter_id, 'name', _alias);
  INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source, chapter_id)
  VALUES (auth.uid(), 'chapter_alias_added', 'chapters', _chapter_id::text, jsonb_build_object('alias', btrim(_alias)), 'system', _chapter_id);
END $$;

CREATE FUNCTION public.remove_chapter_alias(_chapter_id uuid, _alias text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.require_platform_owner();
  DELETE FROM public.chapter_identities i USING public.chapters c
  WHERE c.id = _chapter_id AND i.chapter_id = c.id AND i.kind = 'name'
    AND i.key = public.chapter_identity_key(_alias)
    AND i.key NOT IN (public.chapter_identity_key(c.name), public.chapter_identity_key(c.greek_letters));
  IF NOT FOUND THEN RAISE EXCEPTION 'The current name cannot be removed' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.audit_log (user_id, action_type, target_type, target_id, details, source, chapter_id)
  VALUES (auth.uid(), 'chapter_alias_removed', 'chapters', _chapter_id::text, jsonb_build_object('alias', btrim(_alias)), 'system', _chapter_id);
END $$;

CREATE FUNCTION public.list_platform_chapters()
RETURNS TABLE (id uuid, name text, chapter_type text, university text, location text, status text, is_default boolean,
  join_code text, aliases text[], active_members bigint, pending_members bigint, admins text[], created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
#variable_conflict use_column
BEGIN
  PERFORM public.require_platform_owner();
  RETURN QUERY
  SELECT c.id, c.name, c.chapter_type, c.university, c.location, c.status,
    coalesce(c.settings->>'is_default' = 'true', false), c.join_code,
    ARRAY(SELECT i.label FROM public.chapter_identities i WHERE i.chapter_id = c.id AND i.kind = 'name'
      AND i.key <> public.chapter_identity_key(c.name) ORDER BY i.label),
    (SELECT count(*) FROM public.chapter_memberships m WHERE m.chapter_id = c.id AND m.status = 'active'),
    (SELECT count(*) FROM public.chapter_memberships m WHERE m.chapter_id = c.id AND m.status = 'pending'),
    ARRAY(SELECT p.full_name FROM public.chapter_memberships m JOIN public.profiles p ON p.user_id = m.user_id
      WHERE m.chapter_id = c.id AND m.role = 'admin' AND m.status = 'active' ORDER BY p.full_name),
    c.created_at
  FROM public.chapters c ORDER BY c.name;
END $$;

-- ---------------------------------------------------------------------------
-- Membership
-- ---------------------------------------------------------------------------

-- The only path that changes a role. The default chapter mirrors to user_roles.
CREATE FUNCTION public.set_chapter_member_role(_chapter_id uuid, _user_id uuid, _role public.app_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _current public.app_role;
BEGIN
  IF NOT (public.is_platform_owner() OR public.has_chapter_role(auth.uid(), _chapter_id, 'admin')) THEN
    RAISE EXCEPTION 'Not authorized to change roles in this chapter' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.chapters WHERE id = _chapter_id FOR UPDATE;
  SELECT role INTO _current FROM public.chapter_memberships WHERE chapter_id = _chapter_id AND user_id = _user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not a member of this chapter' USING ERRCODE = 'P0002'; END IF;
  IF _current = 'admin' AND _role <> 'admin' AND NOT EXISTS (
    SELECT 1 FROM public.chapter_memberships
    WHERE chapter_id = _chapter_id AND user_id <> _user_id AND role = 'admin' AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'A chapter needs at least one admin' USING ERRCODE = '23514';
  END IF;
  UPDATE public.chapter_memberships SET role = _role WHERE chapter_id = _chapter_id AND user_id = _user_id;
  IF EXISTS (SELECT 1 FROM public.chapters WHERE id = _chapter_id AND settings->>'is_default' = 'true') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, _role) ON CONFLICT DO NOTHING;
    DELETE FROM public.user_roles WHERE user_id = _user_id AND role <> _role;
  END IF;
END $$;

CREATE FUNCTION public.assign_chapter_admin(_chapter_id uuid, _email text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _user uuid;
BEGIN
  PERFORM public.require_platform_owner();
  SELECT id INTO _user FROM auth.users WHERE lower(email) = lower(btrim(_email));
  IF NOT FOUND THEN RAISE EXCEPTION 'No account uses that email' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.chapter_memberships (chapter_id, user_id, role, status) VALUES (_chapter_id, _user, 'admin', 'active')
  ON CONFLICT (chapter_id, user_id) DO UPDATE SET status = 'active';
  PERFORM public.set_chapter_member_role(_chapter_id, _user, 'admin');
END $$;

REVOKE UPDATE ON public.chapter_memberships FROM authenticated;
GRANT UPDATE (status) ON public.chapter_memberships TO authenticated;

-- A new account belongs to no chapter until it joins one.
CREATE OR REPLACE FUNCTION public.sync_default_chapter_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.chapter_memberships m SET role = NEW.role
  FROM public.chapters c
  WHERE c.id = m.chapter_id AND c.settings->>'is_default' = 'true' AND m.user_id = NEW.user_id AND m.role <> NEW.role;
  RETURN NEW;
END $$;

-- An inactive chapter grants nothing.
CREATE OR REPLACE FUNCTION public.is_chapter_member(_user_id uuid, _chapter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chapter_memberships m JOIN public.chapters c ON c.id = m.chapter_id
    WHERE m.user_id = _user_id AND m.chapter_id = _chapter_id AND m.status = 'active' AND c.status = 'active')
$$;
CREATE OR REPLACE FUNCTION public.has_chapter_role(_user_id uuid, _chapter_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chapter_memberships m JOIN public.chapters c ON c.id = m.chapter_id
    WHERE m.user_id = _user_id AND m.chapter_id = _chapter_id AND m.role = _role AND m.status = 'active' AND c.status = 'active')
$$;

CREATE TABLE public.chapter_join_failures (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_chapter_join_failures ON public.chapter_join_failures(user_id, created_at);
ALTER TABLE public.chapter_join_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chapter_join_failures FROM PUBLIC, anon, authenticated;

-- Returns a status instead of raising, so failed attempts are recorded.
DROP FUNCTION public.join_chapter_with_code(text);
CREATE FUNCTION public.join_chapter_with_code(_join_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _chapter public.chapters%ROWTYPE;
  _status text;
  _role public.app_role := 'member';
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('join:' || auth.uid()::text));
  DELETE FROM public.chapter_join_failures WHERE user_id = auth.uid() AND created_at < now() - interval '1 hour';
  IF (SELECT count(*) FROM public.chapter_join_failures WHERE user_id = auth.uid()) >= 10 THEN
    RETURN jsonb_build_object('status', 'rate_limited');
  END IF;

  SELECT * INTO _chapter FROM public.chapters
  WHERE join_code = upper(regexp_replace(coalesce(_join_code, ''), '[^A-Za-z0-9]', '', 'g')) AND status = 'active';
  IF NOT FOUND THEN
    INSERT INTO public.chapter_join_failures (user_id) VALUES (auth.uid());
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT status INTO _status FROM public.chapter_memberships WHERE chapter_id = _chapter.id AND user_id = auth.uid();
  IF FOUND THEN
    RETURN jsonb_build_object('status', CASE _status WHEN 'active' THEN 'already_member' ELSE _status END,
      'chapter_id', _chapter.id, 'name', _chapter.name);
  END IF;

  _status := CASE WHEN _chapter.join_requires_approval THEN 'pending' ELSE 'active' END;
  INSERT INTO public.chapter_memberships (chapter_id, user_id, role, status, is_primary)
  VALUES (_chapter.id, auth.uid(), _role, _status,
    NOT EXISTS (SELECT 1 FROM public.chapter_memberships WHERE user_id = auth.uid()));
  -- A role left over from an earlier membership must not come back.
  IF _chapter.settings->>'is_default' = 'true' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (auth.uid(), _role) ON CONFLICT DO NOTHING;
    DELETE FROM public.user_roles WHERE user_id = auth.uid() AND role <> _role;
  END IF;
  RETURN jsonb_build_object('status', CASE _status WHEN 'active' THEN 'joined' ELSE 'pending' END,
    'chapter_id', _chapter.id, 'name', _chapter.name);
END $$;

-- ---------------------------------------------------------------------------
-- Grants (Supabase grants EXECUTE to API roles by default)
-- ---------------------------------------------------------------------------
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
      'is_platform_owner','require_platform_owner','chapter_identity_key','edit_distance','claim_chapter_identity',
      'sync_chapter_identity','audit_chapter_change','audit_platform_owner_change','audit_membership_change',
      'create_chapter','update_chapter_identity','set_chapter_status','add_chapter_alias','remove_chapter_alias',
      'list_platform_chapters','set_chapter_member_role','assign_chapter_admin','join_chapter_with_code')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
      'is_platform_owner','create_chapter','update_chapter_identity','set_chapter_status','add_chapter_alias',
      'remove_chapter_alias','list_platform_chapters','set_chapter_member_role','assign_chapter_admin','join_chapter_with_code')
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
