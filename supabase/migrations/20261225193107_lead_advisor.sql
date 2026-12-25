-- A chapter can have several advisors; one of them heads the members page.
-- Holds the person's user id, or their alumni record's id when they have no account.
ALTER TABLE public.chapters ADD COLUMN lead_advisor uuid;
GRANT SELECT (lead_advisor) ON public.chapters TO authenticated;

CREATE FUNCTION public.set_lead_advisor(_chapter_id uuid, _person uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_permission(_chapter_id, 'manage_members') THEN
    RAISE EXCEPTION 'Not authorized to edit members' USING ERRCODE = '42501';
  END IF;
  IF _person IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.get_directory(_chapter_id) d WHERE d.is_advisor AND (d.user_id = _person OR d.alumni_id = _person)) THEN
    RAISE EXCEPTION 'Choose one of the chapter advisors' USING ERRCODE = '22023';
  END IF;
  UPDATE public.chapters SET lead_advisor = _person WHERE id = _chapter_id;
  PERFORM public.audit(_chapter_id, 'lead_advisor_changed', 'member', _person::text, '{}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.set_lead_advisor(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_lead_advisor(uuid, uuid) TO authenticated;
