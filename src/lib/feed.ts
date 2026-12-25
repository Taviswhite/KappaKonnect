import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";
import { prepareImage } from "@/lib/media";

export type Post = Tables<"posts"> & { post_media: Pick<Tables<"post_media">, "id" | "path" | "kind" | "position">[] };
export const FEED_VIEWS = { review: "To review", published: "Published", archived: "Archived" } as const;
export type FeedView = keyof typeof FEED_VIEWS;

export const sortMedia = (posts: Post[]): Post[] => posts.map((p) => ({ ...p, post_media: [...p.post_media].sort((a, b) => a.position - b.position) }));

const BUCKET = "chapter-feed";
const VIDEO: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
const MAX_VIDEO = 50 * 1024 * 1024;
export const MAX_FILES = 10;
export const FEED_ACCEPT = ["image/jpeg", "image/png", "image/webp", ...Object.keys(VIDEO)].join(",");

export function fileProblem(file: Pick<File, "type" | "size" | "name">): string | null {
  if (file.type in VIDEO) return file.size > MAX_VIDEO ? `${file.name} is over 50 MB` : null;
  return /^image\/(jpeg|png|webp)$/.test(file.type) ? null : `${file.name} is not a supported photo or video`;
}

export function usePosts(view: FeedView | "featured" | "feed") {
  const { user, activeChapter } = useAuth();
  return useQuery({
    queryKey: ["posts", activeChapter?.id, user?.id, view],
    enabled: !!user && !!activeChapter,
    queryFn: async () => {
      const query = supabase.from("posts").select("*, post_media(id, path, kind, position)").eq("chapter_id", activeChapterId());
      const filtered = view === "review" ? query.eq("status", "pending")
        : view === "archived" ? query.in("status", ["archived", "rejected"])
        // The author also sees what is still waiting for approval.
        : view === "feed" ? query.or(`status.eq.approved,and(status.eq.pending,author_id.eq.${user!.id})`)
        : view === "featured" ? query.eq("status", "approved").order("featured", { ascending: false })
        : query.eq("status", "approved");
      const { data, error } = await filtered.order("created_at", { ascending: view === "review" }).limit(view === "featured" ? 6 : 50);
      if (error) throw error;
      // Home shows what leaders featured, or the latest approved posts until they do.
      const chosen = view === "featured" && data.some((p) => p.featured) ? data.filter((p) => p.featured) : data;
      return sortMedia(chosen as Post[]);
    },
  });
}

export function useFeedUrls(posts: Post[] | undefined) {
  const paths = (posts ?? []).flatMap((p) => p.post_media.map((m) => m.path)).sort();
  const { data } = useQuery({
    queryKey: ["feed-urls", paths],
    enabled: paths.length > 0,
    staleTime: 45 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
      if (error) throw error;
      return new Map(data.map((d) => [d.path ?? "", d.signedUrl]));
    },
  });
  return (path: string) => data?.get(path) || undefined;
}

export const removeFeedFiles = (paths: string[]) => supabase.storage.from(BUCKET).remove(paths);

export async function submitPost(files: File[], caption: string, userId: string, onProgress: (done: number) => void, extra: { eventId?: string; achievement?: boolean } = {}) {
  const chapter = activeChapterId();
  const paths: string[] = [];
  try {
    for (const file of files) {
      const video = VIDEO[file.type];
      const path = `${chapter}/${userId}/${crypto.randomUUID()}.${video ?? "jpg"}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, video ? file : await prepareImage(file), { contentType: video ? file.type : "image/jpeg" });
      if (error) throw new Error(`Could not upload ${file.name}`);
      paths.push(path);
      onProgress(paths.length);
    }
    const { error } = await supabase.rpc("submit_post", { _chapter_id: chapter, _caption: caption, _paths: paths, _event_id: extra.eventId, _achievement: extra.achievement });
    if (error) throw new Error(error.code === "54000" ? error.message : "Could not submit your post");
  } catch (e) {
    if (paths.length) void removeFeedFiles(paths);
    throw e;
  }
}
