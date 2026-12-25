import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Pin } from "lucide-react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { markAnnouncementRead, useHomeAnnouncements, type Announcement } from "@/lib/announcements";
import { formatIn } from "@/lib/time";
import { HomeList } from "./HomeSection";

const LINK = "inline-flex min-h-11 items-center font-medium text-gold underline underline-offset-4";

export function HomeAnnouncements() {
  const { activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useHomeAnnouncements();
  const [open, setOpen] = useState<Announcement | null>(null);
  const marked = useRef<Promise<void>>();
  // One with a time limit stays for everyone until then, so there is nothing to record.
  const show = (a: Announcement) => { setOpen(a); marked.current = a.show_until ? undefined : markAnnouncementRead(a.id); };
  // Leaves the list once closed, not while it is being read.
  const close = async () => { setOpen(null); await marked.current; await queryClient.invalidateQueries({ queryKey: ["announcements"] }); };
  return (
    <>
      <HomeList items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No announcements">
        {(a) => (
          <button type="button" onClick={() => show(a)} className="block w-full py-3 text-left transition-colors hover:bg-muted/50">
            <span className="flex items-baseline justify-between gap-3">
              <span className="line-clamp-2 font-semibold">{a.pinned && <Pin className="mr-1.5 inline h-3.5 w-3.5 fill-current text-gold" aria-label="Pinned" />}{a.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}</span>
            </span>
            <span className="line-clamp-2 text-sm text-muted-foreground">{a.message}</span>
          </button>
        )}
      </HomeList>
      {open && (
        <Dialog open onOpenChange={(next) => !next && void close()}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader className="text-left">
              <DialogTitle className="break-words">{open.title}</DialogTitle>
              <DialogDescription>{formatIn(open.created_at, activeChapter!.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</DialogDescription>
            </DialogHeader>
            <p className="whitespace-pre-line break-words">{open.message}</p>
            {open.link && (/^https:\/\//i.test(open.link)
              ? <a href={open.link} target="_blank" rel="noopener noreferrer" className={LINK}>Open link</a>
              : <Link to={open.link} onClick={() => void close()} className={LINK}>Open</Link>)}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
