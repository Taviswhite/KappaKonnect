-- Moderated activity feed. Every post waits for a moderator, whoever wrote it.

CREATE TABLE public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  author_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  caption text CHECK (char_length(caption) <= 2000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','archived')),
  featured boolean NOT NULL DEFAULT false,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  reject_reason text CHECK (char_length(reject_reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT featured_is_public CHECK (NOT featured OR status = 'approved')
);
CREATE INDEX idx_posts_chapter ON public.posts(chapter_id, status, created_at DESC);
CREATE INDEX idx_posts_author ON public.posts(author_id);
CREATE INDEX idx_posts_reviewer ON public.posts(reviewed_by);
CREATE TABLE public.post_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  path text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('image','video')),
  position smallint NOT NULL
);
CREATE INDEX idx_post_media_post ON public.post_media(post_id, position);
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.posts, public.post_media FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.posts TO authenticated;
GRANT SELECT ON public.post_media TO authenticated;
CREATE POLICY posts_select ON public.posts FOR SELECT TO authenticated
  USING (public.in_chapter(chapter_id) AND (status = 'approved' OR author_id = auth.uid() OR public.has_permission(chapter_id, 'moderate_feed')));
CREATE POLICY posts_delete ON public.posts FOR DELETE TO authenticated
  USING (public.in_chapter(chapter_id) AND (author_id = auth.uid() OR public.has_permission(chapter_id, 'moderate_feed')));
-- Runs under the reader's own access to posts.
CREATE POLICY post_media_select ON public.post_media FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id));

-- Files: <chapter>/<uploader>/<random>.<ext>
CREATE FUNCTION public.can_upload_feed(_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF _name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|mp4|mov|webm)$' OR split_part(_name, '/', 2) <> auth.uid()::text THEN
    RETURN false;
  END IF;
  RETURN public.in_chapter(split_part(_name, '/', 1)::uuid) AND (
    SELECT count(*) < 60 FROM storage.objects o WHERE o.bucket_id = 'chapter-feed' AND split_part(o.name, '/', 2) = auth.uid()::text
      AND o.created_at > now() - interval '1 day');
END $$;
CREATE FUNCTION public.can_delete_feed(_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF _name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/' THEN RETURN false; END IF;
  RETURN split_part(_name, '/', 2) = auth.uid()::text OR public.has_permission(split_part(_name, '/', 1)::uuid, 'moderate_feed');
END $$;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('chapter-feed', 'chapter-feed', false, 52428800, ARRAY['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm']);
CREATE POLICY chapter_feed_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chapter-feed' AND public.can_upload_feed(name));
CREATE POLICY chapter_feed_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chapter-feed' AND (split_part(name, '/', 2) = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.post_media m WHERE m.path = objects.name)));
CREATE POLICY chapter_feed_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chapter-feed' AND public.can_delete_feed(name));

CREATE FUNCTION public.submit_post(_chapter_id uuid, _caption text, _paths text[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _id uuid; _me uuid := auth.uid(); _count integer := coalesce(cardinality(_paths), 0);
BEGIN
  IF _me IS NULL OR NOT public.in_chapter(_chapter_id) THEN RAISE EXCEPTION 'Not a member of this chapter' USING ERRCODE = '42501'; END IF;
  IF _count NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'Add between 1 and 10 photos or videos' USING ERRCODE = '22023'; END IF;
  -- Only files this person uploaded, to this chapter, that really exist.
  IF (SELECT count(*) FROM storage.objects o WHERE o.bucket_id = 'chapter-feed' AND o.name = ANY (_paths)
      AND o.name LIKE _chapter_id::text || '/' || _me::text || '/%') <> _count THEN
    RAISE EXCEPTION 'Upload the files first' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('posts:' || _me::text));
  IF (SELECT count(*) FROM public.posts WHERE author_id = _me AND chapter_id = _chapter_id AND status = 'pending') >= 10 THEN
    RAISE EXCEPTION 'You have 10 posts waiting for review' USING ERRCODE = '54000';
  END IF;
  INSERT INTO public.posts (chapter_id, author_id, caption) VALUES (_chapter_id, _me, nullif(btrim(_caption), '')) RETURNING id INTO _id;
  INSERT INTO public.post_media (post_id, path, kind, position)
  SELECT _id, p, CASE WHEN p ~ '\.(mp4|mov|webm)$' THEN 'video' ELSE 'image' END, n FROM unnest(_paths) WITH ORDINALITY u(p, n);
  RETURN _id;
END $$;

CREATE FUNCTION public.moderate_post(_post_id uuid, _action text, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _p public.posts; _why text := nullif(btrim(_reason), '');
BEGIN
  SELECT * INTO _p FROM public.posts WHERE id = _post_id FOR UPDATE;
  IF _p.id IS NULL OR NOT public.has_permission(_p.chapter_id, 'moderate_feed') THEN
    RAISE EXCEPTION 'Not authorized to moderate posts' USING ERRCODE = '42501';
  END IF;
  IF _action = 'approve' AND _p.status <> 'approved' THEN
    UPDATE public.posts SET status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = NULL WHERE id = _p.id;
  ELSIF _action = 'reject' AND _p.status = 'pending' THEN
    UPDATE public.posts SET status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = _why WHERE id = _p.id;
  ELSIF _action = 'archive' AND _p.status = 'approved' THEN
    UPDATE public.posts SET status = 'archived', featured = false WHERE id = _p.id;
  ELSIF _action IN ('feature','unfeature') AND _p.status = 'approved' THEN
    UPDATE public.posts SET featured = (_action = 'feature') WHERE id = _p.id;
  ELSE
    RAISE EXCEPTION 'That does not apply to this post' USING ERRCODE = '22023';
  END IF;
  PERFORM public.audit(_p.chapter_id, 'post_' || _action, 'post', _p.id::text, CASE WHEN _why IS NOT NULL THEN jsonb_build_object('reason', _why) END);
  IF _p.status = 'pending' AND _p.author_id <> auth.uid() AND public.is_chapter_member(_p.author_id, _p.chapter_id) THEN
    INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
    VALUES (_p.author_id, CASE _action WHEN 'approve' THEN 'Your post was approved' ELSE 'Your post was not approved' END,
      coalesce(_why, left(_p.caption, 100), 'Chapter feed'), 'system', '/feed?view=mine', auth.uid());
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.can_upload_feed(text), public.can_delete_feed(text), public.submit_post(uuid, text, text[]), public.moderate_post(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_upload_feed(text), public.can_delete_feed(text), public.submit_post(uuid, text, text[]), public.moderate_post(uuid, text, text) TO authenticated;
