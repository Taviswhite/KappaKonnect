import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { PostViewer } from "@/components/feed/PostMedia";
import { EventCard } from "@/components/ui/card-24";
import { useAuth } from "@/contexts/AuthContext";
import { useDirectory } from "@/lib/directory";
import { useFeedUrls, usePosts } from "@/lib/feed";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const ROTATE_MS = 6000;

/** The chapter's photos, filling most of the screen. Hidden until a post is approved. */
export function FeaturedPosts() {
  const { activeChapter } = useAuth();
  const { data: posts } = usePosts("featured");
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

  if (!count) return null;
  const post = posts![index % count];
  const cover = post.post_media[0];
  const src = cover && url(cover.path);
  const author = people.find((p) => p.user_id === post.author_id);
  const zone = activeChapter!.timezone;
  const move = (by: number) => { setPlaying(false); setIndex((i) => (i + by + count) % count); };

  return (
    <section aria-label="Chapter photos">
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
          action={count > 1 && (
            <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause rotation" : "Play rotation"} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          )}
        />
      </div>
      <div className="flex min-h-11 items-center justify-between">
        <div className="-ml-2 flex">
          {count > 1 && posts!.map((p, i) => (
            <button key={p.id} type="button" aria-label={`Post ${i + 1} of ${count}`} aria-current={i === index % count} onClick={() => { setPlaying(false); setIndex(i); }} className="flex h-11 w-8 items-center justify-center">
              <span className={cn("h-2 rounded-full transition-all duration-200", i === index % count ? "w-5 bg-accent" : "w-2 bg-muted-foreground/50")} />
            </button>
          ))}
        </div>
        <Link to="/feed" className="flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-foreground">All photos</Link>
      </div>
      {open && <PostViewer post={post} url={url} onClose={() => setOpen(false)} />}
    </section>
  );
}
