-- One directory of members and alumni, with real titles and advisor flags.

ALTER TABLE public.chapter_memberships ADD COLUMN is_advisor boolean NOT NULL DEFAULT false;
ALTER TABLE public.alumni ADD COLUMN is_advisor boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.set_chapter_advisor(_chapter_id uuid, _user_id uuid, _alumni_id uuid, _is_advisor boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_permission(_chapter_id, 'manage_members') THEN
    RAISE EXCEPTION 'Not authorized to edit members' USING ERRCODE = '42501';
  END IF;
  IF num_nonnulls(_user_id, _alumni_id) = 0 OR _is_advisor IS NULL THEN
    RAISE EXCEPTION 'Choose a person' USING ERRCODE = '22023';
  END IF;
  UPDATE public.chapter_memberships SET is_advisor = _is_advisor WHERE chapter_id = _chapter_id AND user_id = _user_id;
  UPDATE public.alumni SET is_advisor = _is_advisor WHERE chapter_id = _chapter_id AND id = _alumni_id;
  PERFORM public.audit(_chapter_id, 'advisor_changed', CASE WHEN _user_id IS NULL THEN 'alumni' ELSE 'member' END,
    coalesce(_user_id, _alumni_id)::text, jsonb_build_object('advisor', _is_advisor));
END $$;

-- One row per person. An alumni record belonging to a current account (linked,
-- or the same confirmed email) is folded into that account's row.
CREATE FUNCTION public.get_directory(_chapter_id uuid)
RETURNS TABLE (key text, user_id uuid, alumni_id uuid, full_name text, avatar_url text, role public.app_role, title text,
  is_advisor boolean, is_featured boolean, committees text[], chairs text[], email text, phone text, phone_public boolean, bio text, degree text,
  graduation_year integer, line_label text, line_order integer, crossing_year integer, chapter text, linkedin_url text,
  current_company text, current_position text, industry text, location text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE _me uuid := auth.uid(); _officer boolean := public.is_chapter_officer(_chapter_id);
  _name text := (SELECT name FROM public.chapters WHERE id = _chapter_id);
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  IF NOT public.in_chapter(_chapter_id) THEN RETURN; END IF;
  RETURN QUERY
  WITH mem AS (
    SELECT m.user_id, m.role, m.title, m.is_advisor, p.full_name, p.avatar_url, p.email, p.phone, p.phone_public, p.bio, p.graduation_year,
      p.line_name, p.line_order, p.crossing_year, p.chapter, p.linkedin_url, p.current_company, p.current_position, p.industry, p.location,
      (SELECT lower(u.email) FROM auth.users u WHERE u.id = m.user_id AND u.email_confirmed_at IS NOT NULL) AS login
    FROM public.chapter_memberships m JOIN public.profiles p ON p.user_id = m.user_id
    WHERE m.chapter_id = _chapter_id AND m.status = 'active'
  ), al AS (
    SELECT a.*, (SELECT mem.user_id FROM mem WHERE mem.user_id = a.user_id OR (a.user_id IS NULL AND mem.login = lower(btrim(a.email))) LIMIT 1) AS member_id
    FROM public.alumni a WHERE a.chapter_id = _chapter_id
  ), linked AS (
    SELECT DISTINCT ON (member_id) * FROM al WHERE member_id IS NOT NULL ORDER BY member_id, al.user_id NULLS LAST, al.updated_at DESC
  )
  SELECT 'm:' || m.user_id, m.user_id, l.id, m.full_name, coalesce(m.avatar_url, l.avatar_url), m.role, m.title,
    m.is_advisor OR coalesce(l.is_advisor, false), coalesce(l.is_featured, false),
    coalesce((SELECT array_agg(c.name ORDER BY c.name) FROM public.committee_members cm JOIN public.committees c ON c.id = cm.committee_id
      WHERE cm.user_id = m.user_id AND c.chapter_id = _chapter_id), '{}'),
    coalesce((SELECT array_agg(c.name ORDER BY c.name) FROM public.committee_members cm JOIN public.committees c ON c.id = cm.committee_id
      WHERE cm.user_id = m.user_id AND cm.is_chair AND c.chapter_id = _chapter_id), '{}'),
    CASE WHEN m.user_id = _me OR _officer THEN m.email END,
    CASE WHEN m.user_id = _me OR _officer OR m.phone_public THEN m.phone END, m.phone_public,
    coalesce(m.bio, l.bio), l.degree, coalesce(m.graduation_year, l.graduation_year), coalesce(l.line_label, m.line_name),
    coalesce(m.line_order, l.line_order), coalesce(m.crossing_year, l.crossing_year), coalesce(m.chapter, l.chapter, _name),
    coalesce(m.linkedin_url, l.linkedin_url), coalesce(m.current_company, l.current_company), coalesce(m.current_position, l.current_position),
    coalesce(m.industry, l.industry), coalesce(m.location, l.location)
  FROM mem m LEFT JOIN linked l ON l.member_id = m.user_id
  UNION ALL
  SELECT 'a:' || a.id, a.user_id, a.id, a.full_name, a.avatar_url, 'alumni'::public.app_role, NULL, a.is_advisor, coalesce(a.is_featured, false), '{}', '{}',
    CASE WHEN a.user_id = _me OR _officer THEN a.email END,
    CASE WHEN a.user_id = _me OR _officer OR a.phone_public THEN a.phone END, coalesce(a.phone_public, false),
    a.bio, a.degree, a.graduation_year, a.line_label, a.line_order, a.crossing_year, coalesce(a.chapter, _name), a.linkedin_url,
    a.current_company, a.current_position, a.industry, a.location
  FROM al a WHERE a.member_id IS NULL
  ORDER BY 4;
END $$;

-- Alumni contact details were readable by every member and only hidden on screen.
DO $$
BEGIN
  REVOKE SELECT ON public.alumni FROM PUBLIC, anon, authenticated;
  EXECUTE (SELECT format('GRANT SELECT (%s) ON public.alumni TO authenticated', string_agg(quote_ident(column_name), ', '))
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'alumni' AND column_name NOT IN ('email', 'phone'));
END $$;

REVOKE ALL ON FUNCTION public.set_chapter_advisor(uuid, uuid, uuid, boolean), public.get_directory(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_chapter_advisor(uuid, uuid, uuid, boolean), public.get_directory(uuid) TO authenticated;
