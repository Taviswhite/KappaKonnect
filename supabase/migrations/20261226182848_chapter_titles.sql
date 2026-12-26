-- Each chapter keeps its own list of titles, in its own order, instead of one
-- list written into the app. The first one heads the members page.
CREATE TABLE public.chapter_titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  position integer NOT NULL DEFAULT 1000,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX chapter_titles_unique_name ON public.chapter_titles(chapter_id, lower(btrim(name)));
ALTER TABLE public.chapter_titles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chapter_titles FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE, INSERT (chapter_id, name, position), UPDATE (name, position) ON public.chapter_titles TO authenticated;
CREATE POLICY chapter_titles_select ON public.chapter_titles FOR SELECT TO authenticated USING (public.in_chapter(chapter_id));
CREATE POLICY chapter_titles_insert ON public.chapter_titles FOR INSERT TO authenticated WITH CHECK (public.has_permission(chapter_id, 'manage_members'));
CREATE POLICY chapter_titles_update ON public.chapter_titles FOR UPDATE TO authenticated USING (public.has_permission(chapter_id, 'manage_members')) WITH CHECK (public.has_permission(chapter_id, 'manage_members'));
CREATE POLICY chapter_titles_delete ON public.chapter_titles FOR DELETE TO authenticated USING (public.has_permission(chapter_id, 'manage_members'));

-- Start from the titles people already hold.
INSERT INTO public.chapter_titles (chapter_id, name, position)
SELECT chapter_id, name, row_number() OVER (PARTITION BY chapter_id ORDER BY since)
FROM (SELECT chapter_id, min(btrim(title)) AS name, min(joined_at) AS since FROM public.chapter_memberships
  WHERE btrim(coalesce(title, '')) <> '' GROUP BY chapter_id, lower(btrim(title))) held;

-- Renaming a title renames it for whoever holds it.
CREATE FUNCTION public.title_renamed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  NEW.name := btrim(NEW.name);
  IF NEW.name <> OLD.name THEN
    UPDATE public.chapter_memberships SET title = NEW.name WHERE chapter_id = NEW.chapter_id AND lower(btrim(title)) = lower(btrim(OLD.name));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER title_renamed BEFORE UPDATE OF name ON public.chapter_titles FOR EACH ROW EXECUTE FUNCTION public.title_renamed();

-- All at once, so two people arranging them cannot leave a mix. Runs with the caller's own access.
CREATE FUNCTION public.order_titles(_chapter_id uuid, _ids uuid[])
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path TO 'public'
AS $$
  UPDATE public.chapter_titles t SET position = o.n FROM unnest(_ids) WITH ORDINALITY o(id, n) WHERE t.id = o.id AND t.chapter_id = _chapter_id;
$$;
REVOKE ALL ON FUNCTION public.title_renamed(), public.order_titles(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_titles(uuid, uuid[]) TO authenticated;
