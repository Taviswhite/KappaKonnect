-- FUNC-2: chat file attachments.
--
-- Files live in a private bucket at  <channel_id>/<uploader_id>/<file>.
-- Reading an object requires access to that channel; uploading requires access
-- to the channel and uploading into your own folder. Messages reference the
-- object path, and a CHECK keeps a message from pointing at someone else's
-- upload or at a different channel.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-attachments',
  'chat-attachments',
  false,
  10485760,
  ARRAY[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Path-based variant of can_access_channel that tolerates malformed folder
-- names (returns false instead of raising on a bad uuid cast).
CREATE OR REPLACE FUNCTION public.can_access_channel_folder(_folder text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF _folder IS NULL OR _folder !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RETURN false;
  END IF;
  RETURN public.can_access_channel(_folder::uuid);
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_channel_folder(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_channel_folder(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Channel members can read chat attachments" ON storage.objects;
DROP POLICY IF EXISTS "Channel members can upload chat attachments" ON storage.objects;
DROP POLICY IF EXISTS "Uploaders and admins can delete chat attachments" ON storage.objects;

CREATE POLICY "Channel members can read chat attachments"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND public.can_access_channel_folder((storage.foldername(name))[1])
  );

CREATE POLICY "Channel members can upload chat attachments"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND public.can_access_channel_folder((storage.foldername(name))[1])
  );

CREATE POLICY "Uploaders and admins can delete chat attachments"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND (
      (storage.foldername(name))[2] = auth.uid()::text
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
    )
  );

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS attachment_name text,
  ADD COLUMN IF NOT EXISTS attachment_type text,
  ADD COLUMN IF NOT EXISTS attachment_size integer;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_attachment_path_scoped CHECK (
    attachment_path IS NULL
    OR (
      channel_id IS NOT NULL
      AND attachment_path LIKE channel_id::text || '/' || user_id::text || '/%'
      AND attachment_path NOT LIKE '%..%'
    )
  ),
  ADD CONSTRAINT messages_attachment_size_limit CHECK (
    attachment_size IS NULL OR (attachment_size >= 0 AND attachment_size <= 10485760)
  ),
  ADD CONSTRAINT messages_attachment_name_length CHECK (
    attachment_name IS NULL OR char_length(attachment_name) <= 255
  );
