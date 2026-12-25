import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { Reels } from "@/components/feed/Reels";
import { EventCard } from "@/components/ui/card-24";
import { useAuth } from "@/contexts/AuthContext";
import { useDirectory } from "@/lib/directory";
import { useFeedUrls, usePosts } from "@/lib/feed";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const ROTATE_MS = 6000;
// Cancels the page padding, to reach every edge of the screen.
const BLEED = "-mx-3 -mt-3 mb-3 sm:-mx-4 sm:-mt-4 md:-mx-6 md:-mt-6";

/** The chapter's photos, on the top half of the screen behind the search bar. Opens into every post, full screen. */
export function FeaturedPosts() {
  const { activeChapter } = useAuth();
  const { data: posts, isLoading } = usePosts("featured");
  const { data: all = [] } = usePosts("feed");
  const { data: people = [] } = useDirectory();
  const url = useFeedUrls(posts);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [open, setOpen] = useState(false);
  const [touch, setTouch] = useState<number | null>(null);
  const count = posts?.length ?? 0;

  useEffect(() => {
    if (!playing || open || count < 2) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, open, count, index]);

  if (isLoading) return <div className={`${BLEED} h-[50svh] min-h-[18rem] animate-pulse bg-muted/50`} role="status" aria-label="Loading" />;
  // Room for the search bar, which sits over the photo when there is one.
  if (!count) return <div className="h-[calc(4rem+env(safe-area-inset-top))]" />;
  const post = posts![index % count];
  const cover = post.post_media[0];
  const src = cover && url(cover.path);
  const author = people.find((p) => p.user_id === post.author_id);
  const zone = activeChapter!.timezone;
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
          onOpen={() => setOpen(true)}
          image={cover?.kind === "image" ? src : undefined}
          media={cover?.kind === "video" && src ? <video src={src} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : undefined}
          month={formatIn(post.created_at, zone, { month: "short" })}
          day={formatIn(post.created_at, zone, { day: "numeric" })}
          attendeeLabel={author?.full_name}
          footer={
            <div className="flex min-h-11 items-center justify-between">
              <div className="-ml-2 flex">
                {count > 1 && posts!.map((p, i) => (
                  <button key={p.id} type="button" aria-label={`Post ${i + 1} of ${count}`} aria-current={i === index % count} onClick={() => { setPlaying(false); setIndex(i); }} className="flex h-11 w-8 items-center justify-center">
                    <span className={cn("h-2 rounded-full transition-all duration-200", i === index % count ? "w-5 bg-accent" : "w-2 bg-white/50")} />
                  </button>
                ))}
              </div>
              <Link to="/feed" className="flex min-h-11 items-center text-sm font-medium text-white underline-offset-4 hover:underline">All photos</Link>
            </div>
          }
          action={count > 1 && (
            <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause rotation" : "Play rotation"} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          )}
        />
      </div>
      {open && <Reels posts={[post, ...all.filter((p) => p.id !== post.id)]} onClose={() => setOpen(false)} />}
    </section>
  );
}
