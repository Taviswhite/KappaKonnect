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

/** What Home shows: until its time is up, or until this person has opened it when no time was set. */
export const onHome = (a: Pick<Announcement, "id" | "show_until">, read: Set<string>, now = Date.now()) =>
  (a.show_until ? Date.parse(a.show_until) > now : !read.has(a.id));

export function useHomeAnnouncements() {
  const { user, activeChapter } = useAuth();
  return useQuery({
    queryKey: ["announcements", activeChapter?.id, "home", user?.id],
    enabled: !!user && !!activeChapter,
    queryFn: async () => {
      const [list, reads] = await Promise.all([
        supabase.from("announcements").select("*").eq("chapter_id", activeChapterId()).is("archived_at", null).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(100),
        supabase.from("announcement_reads").select("announcement_id").eq("user_id", user!.id),
      ]);
      const error = list.error ?? reads.error;
      if (error) throw error;
      const read = new Set(reads.data!.map((r) => r.announcement_id));
      return list.data!.filter((a) => onHome(a, read));
    },
  });
}

export async function markAnnouncementRead(id: string) {
  const { error } = await supabase.from("announcement_reads").insert({ announcement_id: id });
  // 23505: already opened, on another device perhaps.
  if (error && error.code !== "23505") console.error("Could not mark the announcement as read:", error.message);
}
