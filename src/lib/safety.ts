import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

export const REASONS = { harassment: "Harassment or bullying", hate: "Hate", sexual: "Sexual content", violence: "Violence or threats", false: "False information", spam: "Spam", other: "Something else" } as const;
export const REPORT_KINDS = { post: "Post", profile: "Profile", comment: "Comment", job: "Job" } as const;
export type ReportKind = keyof typeof REPORT_KINDS;

/** Everyone this person has blocked. Only they can see it. */
export function useBlocked() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["blocked", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("member_blocks").select("blocked").order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((b) => b.blocked);
    },
  });
}

export function useReports(resolved: boolean) {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["reports", activeChapter?.id, resolved],
    enabled: !!activeChapter,
    queryFn: async () => {
      const query = supabase.from("content_reports").select("*").eq("chapter_id", activeChapterId());
      const { data, error } = await (resolved ? query.not("resolved_at", "is", null) : query.is("resolved_at", null)).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data;
    },
  });
}

/** Things a block hides or shows again. */
export const BLOCK_KEYS = [["blocked"], ["posts"], ["jobs"], ["task-activity"]];
