-- Announcements as records that can be edited, pinned and archived. Members
-- are still notified once, when one is posted.
CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  link text,
  pinned boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT announcement_title CHECK (char_length(btrim(title)) >= 1 AND char_length(title) <= 200),
  CONSTRAINT announcement_message CHECK (char_length(btrim(message)) >= 1 AND char_length(message) <= 2000),
  CONSTRAINT announcement_link CHECK (link IS NULL OR (char_length(link) <= 2048 AND (link ~* '^https://' OR link ~ '^/[^/]')))
);
CREATE INDEX idx_announcements_chapter ON public.announcements(chapter_id, created_at DESC);
CREATE INDEX idx_announcements_author ON public.announcements(created_by);
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.announcements FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.announcements TO authenticated;
GRANT INSERT (chapter_id, title, message, link, pinned, created_by), UPDATE (title, message, link, pinned, archived_at) ON public.announcements TO authenticated;
CREATE POLICY announcements_select ON public.announcements FOR SELECT TO authenticated
  USING (public.in_chapter(chapter_id) AND (archived_at IS NULL OR public.has_permission(chapter_id, 'manage_announcements')));
CREATE POLICY announcements_insert ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.has_permission(chapter_id, 'manage_announcements'));
CREATE POLICY announcements_update ON public.announcements FOR UPDATE TO authenticated USING (public.has_permission(chapter_id, 'manage_announcements'));
CREATE POLICY announcements_delete ON public.announcements FOR DELETE TO authenticated USING (public.has_permission(chapter_id, 'manage_announcements'));

-- Earlier announcements existed only as one notification per member. Keep one
-- record of each, archived, before the trigger below could notify anyone again.
INSERT INTO public.announcements (chapter_id, title, message, link, created_by, created_at, archived_at)
SELECT public.default_chapter_id(), title, message, CASE WHEN link ~* '^https://' OR link ~ '^/[^/]' THEN link END,
  (array_agg(created_by) FILTER (WHERE created_by IS NOT NULL))[1], min(created_at), now()
FROM public.notifications
WHERE type = 'announcement' AND char_length(btrim(title)) BETWEEN 1 AND 200 AND char_length(btrim(message)) BETWEEN 1 AND 2000
GROUP BY title, message, link;

CREATE FUNCTION public.announcement_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _a public.announcements := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications (user_id, title, message, type, link, created_by)
    SELECT m.user_id, NEW.title, NEW.message, 'announcement', coalesce(NEW.link, '/announcements'), NEW.created_by
    FROM public.chapter_memberships m WHERE m.chapter_id = NEW.chapter_id AND m.status = 'active';
  END IF;
  -- Skipped when the whole chapter is being removed.
  IF EXISTS (SELECT 1 FROM public.chapters WHERE id = _a.chapter_id) THEN
    PERFORM public.audit(_a.chapter_id, CASE TG_OP WHEN 'INSERT' THEN 'announcement_posted' WHEN 'DELETE' THEN 'announcement_deleted'
      ELSE CASE WHEN NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL THEN 'announcement_archived' ELSE 'announcement_edited' END END,
      'announcement', _a.id::text, jsonb_build_object('title', _a.title));
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER announcement_changed AFTER INSERT OR UPDATE OR DELETE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.announcement_changed();
CREATE TRIGGER prevent_chapter_change BEFORE UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.prevent_chapter_change();
CREATE TRIGGER update_announcements_updated_at BEFORE UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
REVOKE ALL ON FUNCTION public.announcement_changed() FROM PUBLIC, anon, authenticated;

-- Kept for app versions that still call it.
CREATE OR REPLACE FUNCTION public.create_announcement(
  _title text, _message text, _link text DEFAULT NULL, _created_by uuid DEFAULT NULL, _chapter_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  _target uuid := coalesce(_chapter_id, public.default_chapter_id());
  _safe_link text := nullif(btrim(_link), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  IF NOT public.has_permission(_target, 'manage_announcements') THEN
    RAISE EXCEPTION 'Only E-Board and admins can create announcements' USING ERRCODE = '42501';
  END IF;
  IF _title IS NULL OR char_length(btrim(_title)) = 0 OR char_length(_title) > 200 THEN
    RAISE EXCEPTION 'Announcement title must be 1-200 characters' USING ERRCODE = '22023';
  END IF;
  IF _message IS NULL OR char_length(btrim(_message)) = 0 OR char_length(_message) > 2000 THEN
    RAISE EXCEPTION 'Announcement message must be 1-2000 characters' USING ERRCODE = '22023';
  END IF;
  IF _safe_link IS NOT NULL AND NOT (char_length(_safe_link) <= 2048 AND (_safe_link ~* '^https://' OR _safe_link ~ '^/[^/]')) THEN
    RAISE EXCEPTION 'Invalid announcement link' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.announcements (chapter_id, title, message, link, created_by) VALUES (_target, _title, _message, _safe_link, auth.uid());
END $$;

-- One person's overrides, for the admin editing them.
CREATE FUNCTION public.get_member_permissions(_chapter_id uuid, _user_id uuid)
RETURNS TABLE (permission text, allowed boolean, overridden boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_chapter_role(auth.uid(), _chapter_id, 'admin') THEN
    RAISE EXCEPTION 'Only chapter admins can view permissions' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT p, public.member_has_permission(_user_id, _chapter_id, p),
    EXISTS (SELECT 1 FROM public.member_permissions mp WHERE mp.chapter_id = _chapter_id AND mp.user_id = _user_id AND mp.permission = p)
  FROM unnest(ARRAY['manage_events','manage_announcements','moderate_feed','manage_tasks','manage_requirements','manage_documents',
    'manage_members','view_analytics','use_tasks']) p;
END $$;
REVOKE ALL ON FUNCTION public.get_member_permissions(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_member_permissions(uuid, uuid) TO authenticated;
