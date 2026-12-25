import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

export interface AttendanceSummary { user_id: string; eligible: number; attended: number; excused: number; rate: number | null }

/** Attended out of expected, leaving out excused. Null when nothing has counted yet. */
export function combinedRate(rows: AttendanceSummary[]): number | null {
  const total = (key: "eligible" | "attended" | "excused") => rows.reduce((sum, r) => sum + r[key], 0);
  const counted = total("eligible") - total("excused");
  return counted > 0 ? Math.round((1000 * total("attended")) / counted) / 10 : null;
}

/** The database's attendance calculation: everyone for leaders, only yourself otherwise. */
export function useAttendanceReport() {
  const { user, activeChapter } = useAuth();
  return useQuery({
    queryKey: ["attendance-report", activeChapter?.id, user?.id],
    enabled: !!user && !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("attendance_report", { _chapter_id: activeChapterId() });
      if (error) throw error;
      return data as AttendanceSummary[];
    },
  });
}
