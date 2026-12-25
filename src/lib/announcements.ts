import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";

export type Announcement = Tables<"announcements">;

/** Pinned first, then newest. */
export function useAnnouncements({ archived = false, limit = 100 }: { archived?: boolean; limit?: number } = {}) {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["announcements", activeChapter?.id, archived, limit],
    enabled: !!activeChapter,
    queryFn: async () => {
      const query = supabase.from("announcements").select("*").eq("chapter_id", activeChapterId());
      const { data, error } = await (archived ? query.not("archived_at", "is", null) : query.is("archived_at", null))
        .order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return data;
    },
  });
}
