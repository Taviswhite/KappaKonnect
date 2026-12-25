import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Images, UserPlus, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useCan } from "@/lib/permissions";

interface Action { key: string; label: string; to: string; icon: LucideIcon }

/** Only things waiting on this person. Renders nothing when there are none. */
export function PendingActions() {
  const { user, activeChapter, hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const canModerate = useCan("moderate_feed");
  const { data: actions } = useQuery({
    queryKey: ["pending-actions", user?.id, activeChapter?.id, isAdmin, canModerate],
    enabled: !!user && !!activeChapter && (isAdmin || canModerate),
    refetchInterval: 60_000,
    queryFn: async (): Promise<Action[]> => {
      const chapter = activeChapterId();
      const [requests, posts] = await Promise.all([
        isAdmin ? supabase.from("chapter_memberships").select("id", { count: "exact", head: true }).eq("chapter_id", chapter).eq("status", "pending") : null,
        canModerate ? supabase.from("posts").select("id", { count: "exact", head: true }).eq("chapter_id", chapter).eq("status", "pending") : null,
      ]);
      const error = requests?.error ?? posts?.error;
      if (error) throw error;
      const joining = requests?.count ?? 0;
      const waiting = posts?.count ?? 0;
      return [
        ...(joining ? [{ key: "requests", label: `${joining} join ${joining === 1 ? "request" : "requests"}`, to: "/admin/chapter", icon: UserPlus }] : []),
        ...(waiting ? [{ key: "posts", label: `${waiting} ${waiting === 1 ? "post" : "posts"} to review`, to: "/feed?view=review", icon: Images }] : []),
      ];
    },
  });

  if (!actions?.length) return null;
  return (
    <section aria-labelledby="pending-heading">
      <h2 id="pending-heading" className="sr-only">Needs your attention</h2>
      <ul className="divide-y divide-border rounded-lg border border-gold/50">
        {actions.map((a) => (
          <li key={a.key}>
            <Link to={a.to} className="flex min-h-12 items-center gap-3 px-4 py-2 font-medium transition-colors hover:bg-muted/50">
              <a.icon className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{a.label}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
