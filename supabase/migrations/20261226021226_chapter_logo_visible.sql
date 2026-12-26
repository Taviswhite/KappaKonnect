-- A chapter's logo was visible only to whoever uploaded it. Members of that
-- chapter can now see it; nobody else can, and other files stay as they were.
DROP POLICY chapter_media_select ON storage.objects;
CREATE POLICY chapter_media_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chapter-media' AND (split_part(name, '/', 2) = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.events e WHERE objects.name IN (e.flyer_path, e.cover_path))
    OR EXISTS (SELECT 1 FROM public.chapters c WHERE c.logo_url = objects.name AND public.in_chapter(c.id))));
