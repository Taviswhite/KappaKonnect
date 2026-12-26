import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

/** The titles this chapter uses, in the order it chose. The first heads the members page. */
export function useTitles() {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["titles", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.from("chapter_titles").select("id, name").eq("chapter_id", activeChapterId()).order("position").order("name");
      if (error) throw error;
      return data;
    },
  });
}
