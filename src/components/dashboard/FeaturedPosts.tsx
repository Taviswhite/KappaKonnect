import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Reels } from "@/components/feed/Reels";
import { EventCard } from "@/components/ui/card-24";
import { personById, useDirectory } from "@/lib/directory";
import { useFeedUrls, usePosts, type Post } from "@/lib/feed";
import { cn } from "@/lib/utils";

const ROTATE_MS = 6000;
// Cancels the page padding, to reach every edge of the screen.
const BLEED = "-mx-3 -mt-3 mb-3 sm:-mx-4 sm:-mt-4 md:-mx-6 md:-mt-6";

/** The chapter's photos, on the top half of the screen. Opens into every post, full screen. */
export function FeaturedPosts() {
  const { data: posts, isLoading } = usePosts("featured");
  const { data: all = [] } = usePosts("feed");
  const { data: people = [] } = useDirectory();
  const url = useFeedUrls(posts);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  // The posts as they were when opened, so the one on screen never shifts.
  const [open, setOpen] = useState<{ posts: Post[]; start: number } | null>(null);
  const [touch, setTouch] = useState<number | null>(null);
  const count = posts?.length ?? 0;

  useEffect(() => {
    if (!playing || open || count < 2) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, open, count, index]);

  if (isLoading) return <div className={`${BLEED} h-[50svh] min-h-[18rem] animate-pulse bg-muted/50`} role="status" aria-label="Loading" />;
  if (!count) return <div className="h-[env(safe-area-inset-top)]" />;
  const post = posts![index % count];
  const cover = post.post_media[0];
  const src = cover && url(cover.path);
  const author = personById(people, post.author_id);
  const show = () => {
    const at = all.findIndex((p) => p.id === post.id);
    setOpen(at < 0 ? { posts: [post, ...all], start: 0 } : { posts: all, start: at });
  };
  const move = (by: number) => { setPlaying(false); setIndex((i) => (i + by + count) % count); };

  return (
    <section aria-label="Chapter photos" className={BLEED}>
      <div
        onTouchStart={(e) => setTouch(e.touches[0].clientX)}
        onTouchEnd={(e) => { const by = touch === null ? 0 : e.changedTouches[0].clientX - touch; setTouch(null); if (count > 1 && Math.abs(by) > 50) move(by < 0 ? 1 : -1); }}>
        <EventCard
          hero
          key={post.id}
          title={post.caption?.split("\n")[0] || "Chapter photo"}
          onOpen={show}
          image={cover?.kind === "image" ? src : undefined}
          media={cover?.kind === "video" && src ? <video src={src} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : undefined}
          attendeeLabel={author?.full_name}
          footer={
            count > 1 && (
              <div className="-ml-2 flex">
                {posts!.map((p, i) => (
                  <button key={p.id} type="button" aria-label={`Post ${i + 1} of ${count}`} aria-current={i === index % count} onClick={() => { setPlaying(false); setIndex(i); }} className="flex h-11 w-8 items-center justify-center">
                    <span className={cn("h-2 rounded-full transition-all duration-200", i === index % count ? "w-5 bg-accent" : "w-2 bg-white/50")} />
                  </button>
                ))}
              </div>
            )
          }
          action={count > 1 && (
            <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause rotation" : "Play rotation"} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          )}
        />
      </div>
      {open && <Reels canAdd posts={open.posts} start={open.start} onClose={() => setOpen(null)} />}
    </section>
  );
}
