-- The whole picture behind a profile photo, kept so it can be framed again.
-- Profile photos are public; what was cropped out of one is not, so this is a
-- private bucket that only its owner can use.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatar-originals', 'avatar-originals', false, 5242880, ARRAY['image/jpeg']);
CREATE POLICY avatar_originals_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatar-originals' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY avatar_originals_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatar-originals' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY avatar_originals_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatar-originals' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Deleting an account takes these with it. Otherwise unchanged.
CREATE OR REPLACE FUNCTION public.erase_account_data(_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _email text; _files jsonb;
BEGIN
  IF EXISTS (SELECT 1 FROM public.platform_owners WHERE user_id = _user_id) THEN RETURN jsonb_build_object('blocked', 'platform_owner'); END IF;
  -- Older photos are named after the sign-in email. The address on the profile is not used: people can edit it to name someone else's photo.
  SELECT lower(email) || '.' INTO _email FROM auth.users WHERE id = _user_id AND email <> '';
  SELECT coalesce(jsonb_agg(jsonb_build_object('bucket', o.bucket_id, 'name', o.name)), '[]') INTO _files FROM storage.objects o
  WHERE (o.bucket_id = 'avatar-originals' AND o.name LIKE _user_id::text || '/%')
    OR (o.bucket_id = 'avatars' AND (o.name LIKE _user_id::text || '/%' OR lower(left(o.name, length(_email))) = _email))
    OR (o.bucket_id = 'chapter-feed' AND split_part(o.name, '/', 2) = _user_id::text)
    -- Documents the chapter can see belong to the chapter; private ones go.
    OR (o.bucket_id = 'documents' AND o.name LIKE _user_id::text || '/%' AND NOT EXISTS (
      SELECT 1 FROM public.documents d WHERE coalesce(d.visibility, 'private') <> 'private' AND right(d.file_url, length(o.name)) = o.name));
  DELETE FROM public.documents WHERE created_by = _user_id AND coalesce(visibility, 'private') = 'private';
  DELETE FROM public.alumni WHERE user_id = _user_id;
  DELETE FROM public.violations WHERE user_id = _user_id;
  DELETE FROM public.direct_messages WHERE sender_id = _user_id;
  DELETE FROM public.messages WHERE sender_id = _user_id;
  DELETE FROM public.job_posts WHERE created_by = _user_id;
  DELETE FROM public.task_activity WHERE actor = _user_id AND kind = 'comment';
  RETURN jsonb_build_object('files', _files);
END $$;
