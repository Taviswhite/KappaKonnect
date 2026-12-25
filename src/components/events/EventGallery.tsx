import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Play } from "lucide-react";
import { NewPostDialog } from "@/components/feed/NewPostDialog";
import { Reels } from "@/components/feed/Reels";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { ChapterEvent } from "@/lib/events";
import { sortMedia, useFeedUrls, type Post } from "@/lib/feed";

/** Approved photos of one event. New ones go through the same review as the feed. */
export function EventGallery({ event }: { event: ChapterEvent }) {
  const [open, setOpen] = useState<[number, number] | null>(null);
  const { data: posts } = useQuery({
    queryKey: ["posts", "event", event.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("posts").select("*, post_media(id, path, kind, position)").eq("event_id", event.id).eq("status", "approved").order("created_at");
      if (error) throw error;
      return sortMedia(data as Post[]);
    },
  });
  const url = useFeedUrls(posts);
  if (!posts || (event.media_limit === 0 && !posts.length)) return null;
  return (
    <section>
      <div className="flex min-h-11 items-center justify-between"><h2 className="text-base font-semibold">Photos</h2>
        {event.media_limit > 0 && <NewPostDialog event={event}><Button variant="ghost" className="-mr-3 h-11 px-3"><ImagePlus className="mr-1.5 h-4 w-4" />Add</Button></NewPostDialog>}</div>
      <ul className="grid grid-cols-3 gap-1">
        {posts.flatMap((p, i) => p.post_media.map((m, j) => {
          const src = url(m.path);
          return (
            <li key={m.id} className="aspect-square overflow-hidden rounded-md bg-muted">
              <button type="button" onClick={() => setOpen([i, j])} aria-label={`Open ${p.caption?.slice(0, 60) || "photo"}`} className="relative h-full w-full">
                {src && (m.kind === "video" ? <><video src={src} muted playsInline preload="metadata" className="h-full w-full object-cover" /><Play aria-hidden="true" className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 fill-white text-white drop-shadow" /></> : <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />)}
              </button>
            </li>
          );
        }))}
      </ul>
      {open && <Reels posts={posts} start={open[0]} startMedia={open[1]} onClose={() => setOpen(null)} />}
    </section>
  );
}
