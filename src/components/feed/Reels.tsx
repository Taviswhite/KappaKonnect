import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Flag, Play, Plus, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { AutoVideo } from "@/components/feed/AutoVideo";
import { DeletePost } from "@/components/feed/DeletePost";
import { NewPostDialog } from "@/components/feed/NewPostDialog";
import { ReportDialog } from "@/components/safety/ReportDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { personById, useDirectory } from "@/lib/directory";
import { useFeedUrls, type Post } from "@/lib/feed";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const ROUND = "h-11 w-11 rounded-full bg-black/50 text-white hover:bg-black/70";
// For a mouse, which cannot swipe. Touch screens do not show them.
const ARROW = "absolute top-1/2 hidden [@media(hover:hover)_and_(pointer:fine)]:flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white transition-colors hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

/** Places a scroller once, when it first appears. Doing it again on a later render would undo the reader's own moves. */
function useStartAt(ref: React.MutableRefObject<HTMLDivElement | null>, place: (el: HTMLDivElement) => void) {
  const first = useRef<typeof place | null>(place);
  return useCallback((el: HTMLDivElement | null) => {
    ref.current = el;
    if (el) { first.current?.(el); first.current = null; }
  }, [ref]);
}

/**
 * Moves between one post's photos only for a swipe that is mostly sideways.
 * Left to the browser, a slightly slanted swipe up slides the photos instead
 * of going to the next post, so on touch screens the strip cannot scroll itself.
 */
function useSidewaysSwipe(track: React.MutableRefObject<HTMLDivElement | null>, count: number) {
  const touch = useRef<{ x: number; y: number; left: number; axis: "x" | "y" | null } | null>(null);
  if (count < 2) return {};
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const el = track.current;
      touch.current = el && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, left: el.scrollLeft, axis: null } : null;
    },
    onTouchMove: (e: React.TouchEvent) => {
      const [t, el] = [touch.current, track.current];
      if (!t || !el) return;
      const dx = e.touches[0].clientX - t.x, dy = e.touches[0].clientY - t.y;
      if (!t.axis && Math.hypot(dx, dy) > 8) t.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
      if (t.axis !== "x") return;
      // Follows the finger; snapping would pull against it.
      el.style.scrollSnapType = "none";
      el.scrollLeft = t.left - dx;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const [t, el] = [touch.current, track.current];
      touch.current = null;
      if (!t || !el || t.axis !== "x") return;
      const dx = e.changedTouches[0].clientX - t.x;
      const to = Math.round(t.left / el.clientWidth) + (Math.abs(dx) > 40 ? (dx < 0 ? 1 : -1) : 0);
      el.scrollTo({ left: Math.max(0, Math.min(count - 1, to)) * el.clientWidth, behavior: "smooth" });
      window.setTimeout(() => { el.style.scrollSnapType = ""; }, 400);
    },
  };
}

/** Plays only while it is the one on screen. Tap to pause. */
function ReelVideo({ src, label, active, muted }: { src: string; label: string; active: boolean; muted: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(true);
  const [failed, setFailed] = useState(false);
  const toggle = () => { if (video.current?.paused) void video.current.play().catch(() => undefined); else video.current?.pause(); };
  if (failed) return <p role="alert" className="flex h-full items-center justify-center px-8 text-center">This video cannot play on this device</p>;
  return (
    <button type="button" onClick={toggle} aria-label={`${paused ? "Play" : "Pause"} ${label}`} className="relative h-full w-full">
      <AutoVideo videoRef={video} src={src} active={active} muted={muted} loop onPlay={() => setPaused(false)} onPause={() => setPaused(true)} onError={() => setFailed(true)} className="h-full w-full object-contain" />
      {paused && <Play aria-hidden="true" className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 fill-white/90 text-white/90 drop-shadow" />}
    </button>
  );
}

function Reel({ post, url, start, active, near, muted, first, last, onStep }: {
  post: Post; url: (path: string) => string | undefined; start: number; active: boolean; near: boolean; muted: boolean;
  first: boolean; last: boolean; onStep: (by: number) => void;
}) {
  const { activeChapter } = useAuth();
  const { data: people = [] } = useDirectory();
  const author = personById(people, post.author_id);
  const track = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(start);
  const attach = useStartAt(track, (el) => { el.scrollLeft = start * el.clientWidth; });
  const [expanded, setExpanded] = useState(false);
  // Closed again for the next time it is reached.
  useEffect(() => { if (!active) setExpanded(false); }, [active]);
  const media = post.post_media;
  const label = (i: number) => `${post.caption?.slice(0, 80) || "Chapter photo"}${media.length > 1 ? `, ${i + 1} of ${media.length}` : ""}`;
  const go = (to: number) => track.current?.scrollTo({ left: to * track.current.clientWidth });
  const can = (by: number) => (by < 0 ? index > 0 || !first : index < media.length - 1 || !last);
  const sideways = useSidewaysSwipe(track, media.length);
  // Through this post's own photos, then on to the next post.
  const step = (by: number) => (index + by >= 0 && index + by < media.length ? go(index + by) : onStep(by));

  return (
    <article aria-label={author ? `Post by ${author.full_name}` : "Post"} className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden">
      <div ref={attach}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        {...sideways}
        className={cn("flex h-full touch-pan-y snap-x snap-mandatory overflow-y-hidden [scrollbar-width:none]", "overflow-x-hidden", media.length > 1 && "[@media(hover:hover)_and_(pointer:fine)]:overflow-x-auto")}>
        {media.map((m, i) => {
          // Off-screen posts load nothing until they are next.
          const src = near ? url(m.path) : undefined;
          return (
            <div key={m.id} className="relative h-full w-full shrink-0 snap-center overflow-hidden">
              {!src ? null : m.kind === "video" ? <ReelVideo src={src} label={label(i)} active={active && i === index} muted={muted} /> : (
                <>
                  <img src={src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
                  <img src={src} alt={label(i)} className="relative h-full w-full object-contain" />
                </>
              )}
            </div>
          );
        })}
      </div>
      {can(-1) && <button type="button" aria-label="Previous" onClick={() => step(-1)} className={cn(ARROW, "left-2")}><ChevronLeft className="h-6 w-6" /></button>}
      {can(1) && <button type="button" aria-label="Next" onClick={() => step(1)} className={cn(ARROW, "right-2")}><ChevronRight className="h-6 w-6" /></button>}
      {expanded && <button type="button" aria-label="Close caption" onClick={() => setExpanded(false)} className="absolute inset-0 bg-black/60 animate-in fade-in-0 duration-200" />}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-20">
        <div className="flex items-center gap-3">
          {author && <AlumniAvatar alum={author} className="h-9 w-9 shrink-0" />}
          <div className="min-w-0">
            <p className="truncate font-semibold">{author?.full_name ?? "Former member"}</p>
            <p className="text-sm text-white/80">{formatIn(post.created_at, activeChapter!.timezone, { month: "short", day: "numeric" })}{post.achievement && " · Achievement"}{post.status === "pending" && " · Waiting for approval"}</p>
          </div>
        </div>
        {post.caption && (
          <div className="mt-2 text-[15px] leading-snug">
            {/* One size either way. Closed, it runs on as one paragraph so both lines are used. */}
            <p className={cn("[overflow-wrap:anywhere]", expanded ? "pointer-events-auto max-h-[45dvh] overflow-y-auto overscroll-contain whitespace-pre-line" : "line-clamp-2")}>{post.caption}</p>
            {(post.caption.length > 80 || post.caption.includes("\n")) && (
              <button type="button" aria-expanded={expanded} onClick={() => setExpanded((x) => !x)} className="pointer-events-auto -ml-2 min-h-11 px-2 font-semibold text-white/90">{expanded ? "Show less" : "Show more"}</button>
            )}
          </div>
        )}
        {media.length > 1 && (
          <div aria-hidden="true" className="mt-3 flex justify-center gap-1.5">
            {media.map((m, i) => <span key={m.id} className={cn("h-1.5 rounded-full transition-all duration-200", i === index ? "w-4 bg-white" : "w-1.5 bg-white/50")} />)}
          </div>
        )}
      </div>
    </article>
  );
}

/** Full-screen posts. Swipe up for the next one, and sideways through a post's own photos. */
export function Reels({ posts, start = 0, startMedia = 0, canAdd, onClose }: { posts: Post[]; start?: number; startMedia?: number; canAdd?: boolean; onClose: () => void }) {
  const url = useFeedUrls(posts);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [current, setCurrent] = useState(start);
  const attach = useStartAt(scroller, (el) => { el.scrollTop = start * el.clientHeight; });
  // Phones only start a video by themselves without sound.
  const [muted, setMuted] = useState(true);
  const { user } = useAuth();
  const post = posts[current];
  const go = (to: number) => scroller.current?.scrollTo({ top: to * scroller.current.clientHeight });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent hideClose fullScreen onOpenAutoFocus={(e) => { e.preventDefault(); scroller.current?.focus(); }}
        className="block overflow-hidden bg-black text-white">
        <DialogTitle className="sr-only">Chapter posts</DialogTitle>
        <DialogDescription className="sr-only">Swipe up for the next one, and sideways for more photos in the same post</DialogDescription>
        <div tabIndex={0} aria-label="Posts" role="region"
          ref={attach}
          onScroll={(e) => setCurrent(Math.round(e.currentTarget.scrollTop / Math.max(1, e.currentTarget.clientHeight)))}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            go(current + (e.key === "ArrowDown" ? 1 : -1));
          }}
          className="flex h-full snap-y snap-mandatory flex-col overflow-y-auto overscroll-contain outline-none [scrollbar-width:none]">
          {posts.map((p, i) => <Reel key={p.id} post={p} url={url} start={i === start ? startMedia : 0} active={i === current} near={Math.abs(i - current) <= 1} muted={muted} first={i === 0} last={i === posts.length - 1} onStep={(by) => go(i + by)} />)}
        </div>
        <div className="absolute inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] flex justify-between">
          <DialogClose asChild>
            <Button size="icon" aria-label="Close" className={ROUND}><X className="h-6 w-6" /></Button>
          </DialogClose>
          <div className="flex gap-2">
            {post?.post_media.some((m) => m.kind === "video") && (
              <Button size="icon" aria-label={muted ? "Turn sound on" : "Turn sound off"} onClick={() => setMuted((m) => !m)} className={ROUND}>
                {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </Button>
            )}
            {post && post.author_id === user?.id && <DeletePost post={post} onDeleted={onClose}><Button size="icon" aria-label="Delete your post" className={ROUND}><Trash2 className="h-5 w-5" /></Button></DeletePost>}
            {post && post.author_id !== user?.id && <ReportDialog kind="post" target={post.id}><Button size="icon" aria-label="Report post" className={ROUND}><Flag className="h-5 w-5" /></Button></ReportDialog>}
            {canAdd && <NewPostDialog><Button className="h-11 rounded-full bg-black/50 px-4 text-white hover:bg-black/70"><Plus className="mr-1.5 h-5 w-5" />Add yours</Button></NewPostDialog>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
