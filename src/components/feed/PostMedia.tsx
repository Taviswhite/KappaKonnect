import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Post } from "@/lib/feed";
import { cn } from "@/lib/utils";

/** Swipeable photos and videos. Buttons do the same for mouse and keyboard. */
function Strip({ post, url, full, start = 0, onOpen }: { post: Post; url: (path: string) => string | undefined; full?: boolean; start?: number; onOpen?: (index: number) => void }) {
  const track = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(start);
  const media = post.post_media;
  const go = (to: number) => track.current?.scrollTo({ left: to * track.current.clientWidth, behavior: "smooth" });
  const alt = (i: number) => `${post.caption?.slice(0, 80) || "Chapter photo"}${media.length > 1 ? `, ${i + 1} of ${media.length}` : ""}`;

  return (
    <div className={cn("relative", full && "h-full w-full")}>
      <div ref={(el) => { if (el && !track.current && start) el.scrollLeft = start * el.clientWidth; track.current = el; }}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className={cn("flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]", full ? "h-full" : "aspect-[4/5] rounded-lg bg-black sm:aspect-[4/3]")}>
        {media.map((m, i) => {
          const src = url(m.path);
          return (
            <div key={m.id} className="flex h-full w-full shrink-0 snap-center items-center justify-center">
              {!src ? <div className="h-full w-full animate-pulse bg-muted" />
                : m.kind === "video" ? <video src={src} controls playsInline preload="metadata" aria-label={alt(i)} className="h-full w-full object-contain" />
                : onOpen ? <button type="button" className="h-full w-full" aria-label={`Open ${alt(i)}`} onClick={() => onOpen(i)}><img src={src} alt={alt(i)} loading="lazy" className="h-full w-full object-cover" /></button>
                : <img src={src} alt={alt(i)} className="h-full w-full object-contain" />}
            </div>
          );
        })}
      </div>
      {media.length > 1 && (
        <>
          {index > 0 && <Button variant="secondary" size="icon" aria-label="Previous" onClick={() => go(index - 1)} className="absolute left-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 rounded-full sm:flex"><ChevronLeft className="h-5 w-5" /></Button>}
          {index < media.length - 1 && <Button variant="secondary" size="icon" aria-label="Next" onClick={() => go(index + 1)} className="absolute right-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 rounded-full sm:flex"><ChevronRight className="h-5 w-5" /></Button>}
          <span aria-hidden="true" className="absolute right-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-xs font-medium tabular-nums text-white">{index + 1}/{media.length}</span>
        </>
      )}
    </div>
  );
}

export function PostViewer({ post, url, start = 0, onClose }: { post: Post; url: (path: string) => string | undefined; start?: number; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent hideClose className="flex h-[100dvh] max-w-none flex-col gap-0 rounded-none border-0 bg-black p-0 text-white sm:rounded-none">
        <DialogTitle className="sr-only">Post</DialogTitle>
        <DialogDescription className="sr-only">Photos and videos</DialogDescription>
        <div className="min-h-0 flex-1"><Strip post={post} url={url} full start={start} /></div>
        {post.caption && <p className="max-h-[30dvh] overflow-y-auto whitespace-pre-line break-words p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{post.caption}</p>}
        <DialogClose asChild>
          <Button variant="ghost" size="icon" aria-label="Close" className="absolute left-3 top-[calc(0.75rem+env(safe-area-inset-top))] h-11 w-11 bg-black/50 text-white hover:bg-black/70 hover:text-white"><X className="h-6 w-6" /></Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

export function PostMedia({ post, url }: { post: Post; url: (path: string) => string | undefined }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <Strip post={post} url={url} onOpen={setOpen} />
      {open !== null && <PostViewer post={post} url={url} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}
