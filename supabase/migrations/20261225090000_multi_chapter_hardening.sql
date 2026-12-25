-- Closes privilege gaps introduced by 20261225084052_multi_chapter_foundation.

-- Direct inserts let any user create a chapter with settings.is_default = true
-- and capture new-signup memberships. Creation stays closed until every
-- chapter-owned table enforces isolation; it will return as a checked RPC.
DROP POLICY IF EXISTS "Authenticated users can create a chapter" ON public.chapters;

CREATE UNIQUE INDEX IF NOT EXISTS chapters_single_default
  ON public.chapters ((settings->>'is_default'))
  WHERE settings->>'is_default' = 'true';

-- Column grants: join_code, settings, status and ownership are not client-writable,
-- and join_code is not readable by ordinary members.
REVOKE ALL ON public.chapters FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, name, greek_letters, university, location, description, founded_year,
  logo_url, crest_url, cover_image_url, join_requires_approval, status,
  settings, created_by, created_at, updated_at
) ON public.chapters TO authenticated;
GRANT UPDATE (
  name, greek_letters, university, location, description, founded_year,
  logo_url, crest_url, cover_image_url, join_requires_approval
) ON public.chapters TO authenticated;

REVOKE ALL ON public.chapter_memberships FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.chapter_memberships TO authenticated;
GRANT UPDATE (role, status) ON public.chapter_memberships TO authenticated;

-- gen_random_uuid() is cryptographically random; bytes 6 and 8 carry the
-- UUID version/variant bits, so they are skipped. 10 symbols = 50 bits.
CREATE OR REPLACE FUNCTION public.generate_chapter_join_code()
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code text;
  pos integer;
BEGIN
  LOOP
    bytes := uuid_send(gen_random_uuid());
    code := '';
    FOREACH pos IN ARRAY ARRAY[0, 1, 2, 3, 4, 5, 10, 11, 12, 13] LOOP
      code := code || substr(alphabet, (get_byte(bytes, pos) % 32) + 1, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.chapters WHERE join_code = code);
  END LOOP;
  RETURN code;
END;
$$;

UPDATE public.chapters
SET join_code = public.generate_chapter_join_code(), join_code_rotated_at = now();

CREATE OR REPLACE FUNCTION public.get_chapter_join_code(_chapter_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_chapter_role(auth.uid(), _chapter_id, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Not authorized to view this join code' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT join_code FROM public.chapters WHERE id = _chapter_id);
END;
$$;

-- Removing a legacy role must not leave its privileges behind in the chapter.
CREATE OR REPLACE FUNCTION public.demote_default_chapter_role()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.chapter_memberships m
  SET role = 'member'
  FROM public.chapters c
  WHERE c.id = m.chapter_id
    AND c.settings->>'is_default' = 'true'
    AND m.user_id = OLD.user_id
    AND m.role = OLD.role
    AND m.role <> 'member';
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS demote_user_roles_in_default_chapter ON public.user_roles;
CREATE TRIGGER demote_user_roles_in_default_chapter
  AFTER DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.demote_default_chapter_role();

-- Supabase grants EXECUTE to anon/authenticated by default, so revoke by name.
REVOKE ALL ON FUNCTION public.generate_chapter_join_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_chapter() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_chapter_membership_seed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_default_chapter_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.demote_default_chapter_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_chapter_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_chapter_role(uuid, uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_chapter_with_code(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rotate_chapter_join_code(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_chapter_join_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_chapter_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_chapter_role(uuid, uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_chapter_join_code(uuid) TO authenticated;
