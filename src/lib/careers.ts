import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";

export type Job = Tables<"job_posts">;
export const JOB_KINDS = { full_time: "Full time", part_time: "Part time", internship: "Internship", other: "Other" } as const;

/** Today, or some days from now, as the calendar on this device has it. */
export function today(plus = 0, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + plus);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** A plain date has no time zone, so it is read at noon to stay on its day. */
export const dayLabel = (day: string) => new Date(`${day}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function useJobs() {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["jobs", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.from("job_posts").select("*").eq("chapter_id", activeChapterId()).gte("closes_on", today()).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data;
    },
  });
}
