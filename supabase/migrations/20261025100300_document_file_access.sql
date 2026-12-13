-- SEC-7: private document storage tied to the documents table's visibility.
--
-- Live problem: the storage SELECT policy "Authenticated can view authorized
-- documents" joins documents d but never compares d.file_url with the object
-- being read (every column inside the EXISTS is d.*). Once ANY document is
-- visible to a user, every object in the bucket becomes readable — including
-- listing the bucket to discover other members' private files.
--
-- Also: the untimestamped create_documents_storage.sql would create the bucket
-- as public with an unrestricted SELECT policy if it were ever replayed. This
-- migration pins the bucket private and drops that policy if present.
--
-- And: the documents UPDATE policies had no WITH CHECK, so a member could
-- create a private document and then UPDATE it to visibility = 'public',
-- bypassing the INSERT rule that only admins/e_board may publish.

UPDATE storage.buckets SET public = false WHERE id = 'documents';
DROP POLICY IF EXISTS "Public can view documents" ON storage.objects;

-- Single source of truth for "may the caller see this document row".
CREATE OR REPLACE FUNCTION public.can_view_document(_doc public.documents)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    _doc.visibility = 'public'
    OR _doc.created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
    OR (
      _doc.visibility = 'shared'
      AND COALESCE(_doc.shared_with_roles, ARRAY[]::text[]) && COALESCE(
        (SELECT array_agg(ur.role::text) FROM public.user_roles ur WHERE ur.user_id = auth.uid()),
        ARRAY[]::text[]
      )
    )
  )
$$;

-- May the caller read the storage object at this path?
CREATE OR REPLACE FUNCTION public.can_read_document_object(_object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    split_part(_object_name, '/', 1) = auth.uid()::text
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.file_url = _object_name
        AND public.can_view_document(d)
    )
  )
$$;

REVOKE ALL ON FUNCTION public.can_view_document(public.documents) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_read_document_object(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_document(public.documents) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_read_document_object(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can view authorized documents" ON storage.objects;
CREATE POLICY "Authenticated can view authorized documents"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'documents' AND public.can_read_document_object(name));

-- documents row UPDATE: keep who may edit, but validate the result.
DROP POLICY IF EXISTS "E-Board and admins can update documents" ON public.documents;
DROP POLICY IF EXISTS "Users can update documents" ON public.documents;
CREATE POLICY "Creators and officers can update documents"
  ON public.documents FOR UPDATE
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'e_board'::public.app_role)
    )
    AND (
      COALESCE(visibility, 'private') <> 'public'
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'e_board'::public.app_role)
    )
  );

-- A document's creator cannot be reassigned by a client.
CREATE OR REPLACE FUNCTION public.documents_protect_creator()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Document creator cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.documents_protect_creator() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS documents_protect_creator ON public.documents;
CREATE TRIGGER documents_protect_creator
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.documents_protect_creator();

-- Collapse the four overlapping DELETE policies into one with the same effect
-- (creator, admin, or e_board).
DROP POLICY IF EXISTS "Admins can delete documents" ON public.documents;
DROP POLICY IF EXISTS "E-Board can delete documents" ON public.documents;
DROP POLICY IF EXISTS "Users can delete documents" ON public.documents;
DROP POLICY IF EXISTS "Users can delete own documents" ON public.documents;
CREATE POLICY "Creators and officers can delete documents"
  ON public.documents FOR DELETE
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'e_board'::public.app_role)
  );
