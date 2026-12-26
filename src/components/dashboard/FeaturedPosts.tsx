import { useEffect, useState } from "react";
import { AutoVideo } from "@/components/feed/AutoVideo";
import { NewPostDialog } from "@/components/feed/NewPostDialog";
import { Reels } from "@/components/feed/Reels";
import { EventCard } from "@/components/ui/card-24";
import defaultLogo from "@/assets/app-mark.png";
import { useChapterProfile } from "@/lib/chapter";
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
  const { logo } = useChapterProfile();
  const [index, setIndex] = useState(0);
  const still = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // The posts as they were when opened, so the one on screen never shifts.
  const [open, setOpen] = useState<{ posts: Post[]; start: number } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [touch, setTouch] = useState<number | null>(null);
  const count = posts?.length ?? 0;

  const showsVideo = count > 0 && posts![index % count].post_media[0]?.kind === "video" && !failed.includes(posts![index % count].id);
  // Photos change by themselves. A video plays to its end first.
  useEffect(() => {
    if (still || open || count < 2 || showsVideo) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [still, open, count, index, showsVideo]);

  if (isLoading) return <div className={`${BLEED} h-[50svh] min-h-[18rem] animate-pulse bg-muted/50`} role="status" aria-label="Loading" />;
  // Nothing to show yet: just the chapter's logo, floating on the page. Tapping it adds the first photo.
  if (!count) {
    return (
      <NewPostDialog>
        <button type="button" aria-label="Add the first photo" className={`${BLEED} flex h-[50svh] min-h-[18rem] w-[calc(100%+1.5rem)] items-center justify-center pt-[env(safe-area-inset-top)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:w-[calc(100%+2rem)] md:w-[calc(100%+3rem)]`}>
          {logo !== undefined && <img src={logo ?? defaultLogo} alt="" className="h-1/2 max-w-[60%] object-contain" />}
        </button>
      </NewPostDialog>
    );
  }
  const post = posts![index % count];
  const cover = post.post_media[0];
  const src = cover && url(cover.path);
  const author = personById(people, post.author_id);
  const show = () => {
    const at = all.findIndex((p) => p.id === post.id);
    setOpen(at < 0 ? { posts: [post, ...all], start: 0 } : { posts: all, start: at });
  };
  const move = (by: number) => { setIndex((i) => (i + by + count) % count); };

  return (
    <section aria-label="Chapter photos" className={BLEED}>
      <div className="touch-pan-y"
        onTouchStart={(e) => setTouch(e.touches[0].clientX)}
        onTouchEnd={(e) => { const by = touch === null ? 0 : e.changedTouches[0].clientX - touch; setTouch(null); if (count > 1 && Math.abs(by) > 50) move(by < 0 ? 1 : -1); }}>
        <EventCard
          hero
          key={post.id}
          title={post.caption?.split("\n")[0] || "Chapter photo"}
          onOpen={show}
          image={cover?.kind === "image" ? src : undefined}
          media={cover?.kind === "video" && src ? <AutoVideo src={src} active={!open && !still} loop={count < 2} onEnded={() => move(1)} onError={() => setFailed((f) => [...f, post.id])} className="h-full w-full object-cover" /> : undefined}
          attendeeLabel={author?.full_name}
          footer={
            count > 1 && (
              <div className="-ml-2 flex">
                {posts!.map((p, i) => (
                  <button key={p.id} type="button" aria-label={`Post ${i + 1} of ${count}`} aria-current={i === index % count} onClick={() => { setIndex(i); }} className="flex h-11 w-8 items-center justify-center">
                    <span className={cn("h-2 rounded-full transition-all duration-200", i === index % count ? "w-5 bg-foreground" : "w-2 bg-foreground/40")} />
                  </button>
                ))}
              </div>
            )
          }
        />
      </div>
      {open && <Reels canAdd posts={open.posts} start={open.start} onClose={() => setOpen(null)} />}
    </section>
  );
}
