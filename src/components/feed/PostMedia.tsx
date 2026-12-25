import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Reels } from "@/components/feed/Reels";
import { Button } from "@/components/ui/button";
import type { Post } from "@/lib/feed";

/** One post's photos and videos, swipeable. A photo opens the full-screen posts, starting here. */
export function PostMedia({ post, url, posts = [post] }: { post: Post; url: (path: string) => string | undefined; posts?: Post[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const media = post.post_media;
  const go = (to: number) => track.current?.scrollTo({ left: to * track.current.clientWidth, behavior: "smooth" });
  const alt = (i: number) => `${post.caption?.slice(0, 80) || "Chapter photo"}${media.length > 1 ? `, ${i + 1} of ${media.length}` : ""}`;

  return (
    <div className="relative">
      <div ref={track} onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className="flex aspect-[4/5] snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-lg bg-black [scrollbar-width:none] sm:aspect-[4/3]">
        {media.map((m, i) => {
          const src = url(m.path);
          return (
            <div key={m.id} className="flex h-full w-full shrink-0 snap-center items-center justify-center">
              {!src ? <div className="h-full w-full animate-pulse bg-muted" />
                : m.kind === "video" ? <video src={src} controls playsInline preload="metadata" aria-label={alt(i)} className="h-full w-full object-contain" />
                : <button type="button" className="h-full w-full" aria-label={`Open ${alt(i)}`} onClick={() => setOpen(i)}><img src={src} alt={alt(i)} loading="lazy" className="h-full w-full object-cover" /></button>}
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
      {open !== null && <Reels posts={posts} start={Math.max(0, posts.findIndex((p) => p.id === post.id))} startMedia={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
