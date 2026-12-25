import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useImageUrls } from "@/lib/media";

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
  const url = useImageUrls([query.data?.logo_url ?? null]);
  return { ...query, logo: url(query.data?.logo_url ?? null) };
}
