import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { SendAnnouncementDialog } from "@/components/dialogs/SendAnnouncementDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { HomeList, HomeSection } from "./HomeSection";

const LINK = "block py-3 transition-colors hover:bg-muted/50";

/** Announcements, or everything else the member has been told about. */
export function HomeNotices({ kind }: { kind: "announcements" | "activity" }) {
  const { user, hasRole } = useAuth();
  const announcements = kind === "announcements";
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["home-notices", user?.id, kind],
    enabled: !!user,
    refetchInterval: 60_000,
    queryFn: async () => {
      const query = supabase.from("notifications").select("id, title, message, link, read, created_at").eq("user_id", user!.id);
      const { data, error } = await (announcements ? query.eq("type", "announcement") : query.neq("type", "announcement"))
        .order("created_at", { ascending: false }).limit(announcements ? 3 : 4);
      if (error) throw error;
      return data;
    },
  });

  return (
    <HomeSection title={announcements ? "Announcements" : "Activity"} to="/notifications" action={
      announcements && (hasRole("admin") || hasRole("e_board"))
        ? <SendAnnouncementDialog><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="New announcement"><Plus className="h-5 w-5" /></Button></SendAnnouncementDialog>
        : null
    }>
      <HomeList items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty={announcements ? "No announcements" : "No recent activity"}>
        {(n) => {
          const body = (
            <>
              <span className="flex items-baseline justify-between gap-3">
                <span className="line-clamp-2 font-semibold">
                  {!n.read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" role="img" aria-label="Unread" />}{n.title}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</span>
              </span>
              {n.message && <span className="line-clamp-2 text-sm text-muted-foreground">{n.message}</span>}
            </>
          );
          return n.link && /^https:\/\//i.test(n.link)
            ? <a href={n.link} target="_blank" rel="noopener noreferrer" className={LINK}>{body}</a>
            : <Link to={n.link && /^\/[^/]/.test(n.link) ? n.link : "/notifications"} className={LINK}>{body}</Link>;
        }}
      </HomeList>
    </HomeSection>
  );
}
