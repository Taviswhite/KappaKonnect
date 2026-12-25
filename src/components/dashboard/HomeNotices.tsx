import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Pin, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { AnnouncementDialog } from "@/components/announcements/AnnouncementDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useAnnouncements } from "@/lib/announcements";
import { useCan } from "@/lib/permissions";
import { HomeList, HomeSection } from "./HomeSection";

const ROW = "block py-3 transition-colors hover:bg-muted/50";
const ago = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true });

export function HomeAnnouncements() {
  const canPost = useCan("manage_announcements");
  const { data, isLoading, isError, refetch } = useAnnouncements({ limit: 3 });
  return (
    <HomeSection title="Announcements" to="/announcements" action={canPost &&
      <AnnouncementDialog><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="New announcement"><Plus className="h-5 w-5" /></Button></AnnouncementDialog>}>
      <HomeList items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No announcements">
        {(a) => (
          <Link to="/announcements" className={ROW}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="line-clamp-2 font-semibold">{a.pinned && <Pin className="mr-1.5 inline h-3.5 w-3.5 fill-current text-gold" aria-label="Pinned" />}{a.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{ago(a.created_at)}</span>
            </span>
            <span className="line-clamp-2 text-sm text-muted-foreground">{a.message}</span>
          </Link>
        )}
      </HomeList>
    </HomeSection>
  );
}

/** What this member was told about, apart from announcements shown above. */
export function HomeActivity() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["home-activity", user?.id],
    enabled: !!user,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select("id, title, message, link, read, created_at")
        .eq("user_id", user!.id).neq("type", "announcement").order("created_at", { ascending: false }).limit(4);
      if (error) throw error;
      return data;
    },
  });
  return (
    <HomeSection title="Activity" to="/notifications">
      <HomeList items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No recent activity">
        {(n) => {
          const body = (
            <>
              <span className="flex items-baseline justify-between gap-3">
                <span className="line-clamp-2 font-semibold">{!n.read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" role="img" aria-label="Unread" />}{n.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{ago(n.created_at)}</span>
              </span>
              {n.message && <span className="line-clamp-2 text-sm text-muted-foreground">{n.message}</span>}
            </>
          );
          return n.link && /^https:\/\//i.test(n.link)
            ? <a href={n.link} target="_blank" rel="noopener noreferrer" className={ROW}>{body}</a>
            : <Link to={n.link && /^\/[^/]/.test(n.link) ? n.link : "/notifications"} className={ROW}>{body}</Link>;
        }}
      </HomeList>
    </HomeSection>
  );
}
