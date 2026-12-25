import { useQuery } from "@tanstack/react-query";
import { ArrowRight, UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

/** People asking to join, for the admins who let them in. Renders nothing when there are none. */
export function PendingActions() {
  const { activeChapter, hasRole } = useAuth();
  const { data: joining = 0 } = useQuery({
    queryKey: ["pending-actions", activeChapter?.id],
    enabled: !!activeChapter && hasRole("admin"),
    refetchInterval: 60_000,
    queryFn: async () => {
      const { count, error } = await supabase.from("chapter_memberships").select("id", { count: "exact", head: true }).eq("chapter_id", activeChapterId()).eq("status", "pending");
      if (error) throw error;
      return count ?? 0;
    },
  });
  if (!joining) return null;
  return (
    <Link to="/admin/chapter" className="flex min-h-12 items-center gap-3 rounded-lg border border-foreground/40 px-4 py-2 font-medium transition-colors hover:bg-muted/50">
      <UserPlus className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{joining} join {joining === 1 ? "request" : "requests"}</span>
      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
