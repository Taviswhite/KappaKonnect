import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

export function useCommittees() {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["committees", "with-members", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.from("committees").select("id, name, committee_members(user_id, is_chair)").eq("chapter_id", activeChapterId()).order("name");
      if (error) throw error;
      return data;
    },
  });
}
export type Committee = NonNullable<ReturnType<typeof useCommittees>["data"]>[number];
