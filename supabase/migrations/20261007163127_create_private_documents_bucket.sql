
-- BATCH 2 FIX: storage.objects already has correct private-document RLS policies
-- scoped to a 'documents' bucket, but the bucket itself never existed, so every
-- document upload in the app has been silently failing. Create it as PRIVATE
-- (not public like avatars) since access must go through the existing RLS
-- policies / signed URLs, never a public URL.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,
  26214400,
  ARRAY['application/pdf','image/jpeg','image/jpg','image/png','application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
)
ON CONFLICT (id) DO NOTHING;
