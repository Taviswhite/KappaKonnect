import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MoreVertical, Star, Trash2, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DeletePost } from "@/components/feed/DeletePost";
import { PostMedia } from "@/components/feed/PostMedia";
import { AdminTitle } from "@/components/layout/AdminTitle";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { personById, useDirectory } from "@/lib/directory";
import { FEED_VIEWS, useFeedUrls, usePosts, type FeedView, type Post } from "@/lib/feed";
import { formatIn } from "@/lib/time";

const EMPTY: Record<FeedView, string> = { review: "Nothing to review", published: "No posts", archived: "Nothing archived" };
const STATUS: Record<string, string> = { pending: "Waiting for approval", rejected: "Not approved", archived: "Archived" };

const AdminPosts = () => {
  const { activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const [view, setView] = useState<FeedView>("review");
  const { data: posts, isLoading, isError, refetch } = usePosts(view);
  const url = useFeedUrls(posts);
  const { data: people = [] } = useDirectory();
  const [rejecting, setRejecting] = useState<Post | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const reload = () => Promise.all([["posts"], ["admin-waiting"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));

  const moderate = async (post: Post, action: string, why?: string) => {
    setBusy(true);
    const { error } = await supabase.rpc("moderate_post", { _post_id: post.id, _action: action, _reason: why });
    setBusy(false);
    if (error) toast.error("Could not update the post");
    setRejecting(null);
    await reload();
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <AdminTitle>Posts</AdminTitle>
        </div>
        <FilterMenu sections={[{ label: "Show", value: view, onChange: (v) => setView(v as FeedView), options: Object.entries(FEED_VIEWS) }]} />
        {isLoading ? <div className="aspect-[4/5] animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" />
          : isError ? <div role="alert" className="flex items-center justify-between py-4"><p className="font-medium">Could not load posts</p><Button variant="outline" className="h-11" onClick={() => refetch()}>Retry</Button></div>
          : !posts?.length ? <p className="py-8 text-muted-foreground">{EMPTY[view]}</p>
          : (
            <ul className="space-y-8">
              {posts.map((p) => {
                return (
                  <li key={p.id}>
                    <article className="space-y-2">
                      <div className="flex min-h-11 items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="flex items-center gap-1.5 font-body text-base font-semibold"><span className="truncate">{personById(people, p.author_id)?.full_name ?? "Former member"}</span>
                            {p.featured && <Star className="h-4 w-4 shrink-0 fill-current text-brand" aria-label="Featured" />}</h2>
                          <p className="text-sm text-muted-foreground">{[formatIn(p.created_at, activeChapter!.timezone, { month: "short", day: "numeric" }), STATUS[p.status]].filter(Boolean).join(" · ")}</p>
                        </div>
                        <div className="flex shrink-0">
                          {p.status !== "pending" && <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Post options"><MoreVertical className="h-5 w-5" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-[180px]">
                              {p.status === "approved" && <DropdownMenuItem className="min-h-11" onSelect={() => moderate(p, p.featured ? "unfeature" : "feature")}>{p.featured ? "Remove from Home" : "Feature on Home"}</DropdownMenuItem>}
                              {p.status === "approved" && <DropdownMenuItem className="min-h-11" onSelect={() => moderate(p, "archive")}>Archive</DropdownMenuItem>}
                              {(p.status === "archived" || p.status === "rejected") && <DropdownMenuItem className="min-h-11" onSelect={() => moderate(p, "approve")}>Publish</DropdownMenuItem>}
                            </DropdownMenuContent>
                          </DropdownMenu>}
                          <DeletePost post={p}><Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground" aria-label="Delete post"><Trash2 className="h-5 w-5" /></Button></DeletePost>
                        </div>
                      </div>
                      <PostMedia post={p} url={url} posts={posts} />
                      {p.achievement && <p className="flex items-center gap-1.5 text-sm font-medium text-brand"><Trophy className="h-4 w-4" aria-hidden="true" />Achievement</p>}
                      {p.caption && <p className="whitespace-pre-line break-words">{p.caption}</p>}
                      {p.event_id && <Link to={`/events/${p.event_id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4">View event</Link>}
                      {p.reject_reason && <p className="text-sm text-muted-foreground">Reason: {p.reject_reason}</p>}
                      {view === "review" && (
                        <div className="flex gap-2 pt-1">
                          <Button variant="outline" className="h-11 flex-1" disabled={busy} onClick={() => { setReason(""); setRejecting(p); }}>Reject</Button>
                          <Button className="h-11 flex-1 bg-crimson text-crimson-foreground hover:bg-crimson/90" disabled={busy} onClick={() => moderate(p, "approve")}>Approve</Button>
                        </div>
                      )}
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
      <Dialog open={!!rejecting} onOpenChange={(open) => !open && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Reject post</DialogTitle><DialogDescription>The author sees the reason.</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void moderate(rejecting!, "reject", reason); }}>
            <div className="space-y-1.5"><Label htmlFor="reject-reason">Reason (optional)</Label><Input id="reject-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
            <div className="sheet-footer"><Button type="submit" className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90" disabled={busy}>Reject</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default AdminPosts;
