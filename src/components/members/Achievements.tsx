import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { Reels } from "@/components/feed/Reels";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { sortMedia, useFeedUrls, type Post } from "@/lib/feed";

/** Approved posts this person marked as an achievement. */
export function Achievements({ userId }: { userId: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const { data: posts } = useQuery({
    queryKey: ["posts", "achievements", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("posts").select("*, post_media(id, path, kind, position)")
        .eq("chapter_id", activeChapterId()).eq("author_id", userId).eq("achievement", true).eq("status", "approved").order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return sortMedia(data as Post[]);
    },
  });
  const url = useFeedUrls(posts);
  if (!posts?.length) return null;
  return (
    <section className="space-y-2">
      <h3 className="section-title">Achievements</h3>
      <ul className="-mx-6 flex gap-3 overflow-x-auto overscroll-x-contain px-6 [scrollbar-width:none]">
        {posts.map((p, i) => {
          const cover = p.post_media[0];
          const src = cover && url(cover.path);
          return (
            <li key={p.id} className="w-32 shrink-0">
              <button type="button" onClick={() => setOpen(i)} className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="relative block aspect-square overflow-hidden rounded-xl bg-muted">
                  {src && (cover.kind === "video" ? <><video src={src} muted playsInline preload="metadata" className="h-full w-full object-cover" /><Play aria-hidden="true" className="absolute inset-0 m-auto h-8 w-8 fill-white text-white" /></> : <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />)}
                </span>
                <span className="mt-1.5 line-clamp-2 text-sm">{p.caption || "Achievement"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {open !== null && <Reels posts={posts} start={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
