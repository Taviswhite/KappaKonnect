import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

export type Permission =
  | "manage_events" | "manage_announcements" | "moderate_feed" | "manage_tasks" | "manage_requirements"
  | "manage_documents" | "manage_members" | "view_analytics" | "use_tasks";

/** Decides what to show. The database checks the same permission on every action. */
export function useCan(permission: Permission): boolean {
  const { user, activeChapter } = useAuth();
  const { data } = useQuery({
    queryKey: ["my-permissions", user?.id, activeChapter?.id],
    enabled: !!user && !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_permissions", { _chapter_id: activeChapterId() });
      if (error) throw error;
      return data;
    },
  });
  return !!data?.includes(permission);
}
