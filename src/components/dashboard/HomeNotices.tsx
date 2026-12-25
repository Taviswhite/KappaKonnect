import { formatDistanceToNow } from "date-fns";
import { Pin } from "lucide-react";
import { Link } from "react-router-dom";
import { useAnnouncements } from "@/lib/announcements";
import { HomeList } from "./HomeSection";

const ROW = "block py-3 transition-colors hover:bg-muted/50";
const ago = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true });

export function HomeAnnouncements() {
  const { data, isLoading, isError, refetch } = useAnnouncements({ limit: 3 });
  return (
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
  );
}
