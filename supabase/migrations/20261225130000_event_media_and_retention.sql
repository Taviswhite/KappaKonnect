-- Private storage for event images, one "may add events" rule, and the
-- scheduled clean-up of guest records.

CREATE FUNCTION public.can_add_events(_chapter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT public.has_permission(_chapter_id, 'manage_events')
    OR public.has_chapter_role(auth.uid(), _chapter_id, 'committee_chairman')
    OR EXISTS (SELECT 1 FROM public.committees c WHERE c.chapter_id = _chapter_id AND public.is_committee_chair(c.id))
$$;

-- Paths are <chapter>/<uploader>/<random>.<ext>.
CREATE FUNCTION public.can_upload_media(_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF _name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$' OR split_part(_name, '/', 2) <> auth.uid()::text THEN
    RETURN false;
  END IF;
  RETURN public.can_add_events(split_part(_name, '/', 1)::uuid);
END $$;
CREATE FUNCTION public.can_delete_media(_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF _name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/' THEN RETURN false; END IF;
  RETURN split_part(_name, '/', 2) = auth.uid()::text OR public.has_permission(split_part(_name, '/', 1)::uuid, 'manage_events');
END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('chapter-media', 'chapter-media', false, 5242880, ARRAY['image/jpeg','image/png','image/webp']);
CREATE POLICY chapter_media_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chapter-media' AND public.can_upload_media(name));
-- The events lookup runs under the reader's own access, so an image is visible
-- exactly when an event showing it is.
CREATE POLICY chapter_media_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chapter-media' AND (split_part(name, '/', 2) = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.events e WHERE objects.name IN (e.flyer_path, e.cover_path))));
CREATE POLICY chapter_media_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chapter-media' AND public.can_delete_media(name));

REVOKE ALL ON FUNCTION public.can_add_events(uuid), public.can_upload_media(text), public.can_delete_media(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_add_events(uuid), public.can_upload_media(text), public.can_delete_media(text) TO authenticated;

-- The guest form promises deletion after the chapter's retention period.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    EXECUTE $c$SELECT cron.schedule('purge-old-guests', '17 8 * * *',
      'SELECT public.purge_old_guests(); DELETE FROM public.checkin_tokens WHERE expires_at < now(); DELETE FROM public.checkin_attempts WHERE created_at < now() - interval ''1 day''')$c$;
  END IF;
END $$;
