import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { loadLogo } from "@/lib/media";

/** What the chapter says about itself, and its logo when it has one. */
export function useChapterProfile() {
  const { activeChapter } = useAuth();
  const query = useQuery({
    queryKey: ["chapter-profile", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.from("chapters").select("name, university, location, description, founded_year, logo_url").eq("id", activeChapterId()).single();
      if (error) throw error;
      return data;
    },
  });
  const path = query.data?.logo_url;
  const picture = useQuery({ queryKey: ["chapter-logo", path], enabled: !!path, staleTime: Infinity, gcTime: Infinity, queryFn: () => loadLogo(path!) });
  /** null when there is none to show, undefined until that is known. */
  const logo = path ? picture.data ?? (picture.isError ? null : undefined) : query.isSuccess || query.isError ? null : undefined;
  return { ...query, logo };
}
