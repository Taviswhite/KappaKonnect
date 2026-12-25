import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MoreVertical, Plus, Star, Trophy } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { NewPostDialog } from "@/components/feed/NewPostDialog";
import { PostMedia } from "@/components/feed/PostMedia";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { personById, useDirectory } from "@/lib/directory";
import { FEED_VIEWS, removeFeedFiles, useFeedUrls, usePosts, type FeedView, type Post } from "@/lib/feed";
import { useCan } from "@/lib/permissions";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const EMPTY: Record<FeedView, string> = { feed: "No posts", mine: "You have not posted", review: "Nothing to review", archived: "Nothing archived" };
const STATUS: Record<string, string> = { pending: "Waiting for approval", rejected: "Not approved", archived: "Archived" };

const Feed = () => {
  const { user, activeChapter } = useAuth();
  const canModerate = useCan("moderate_feed");
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const asked = (params.get("view") ?? "") in FEED_VIEWS ? (params.get("view") as FeedView) : "feed";
  const view = !canModerate && (asked === "review" || asked === "archived") ? "feed" : asked;
  const { data: posts, isLoading, isError, refetch } = usePosts(view);
  const url = useFeedUrls(posts);
  const { data: people = [] } = useDirectory();
  const [removing, setRemoving] = useState<Post | null>(null);
  const [rejecting, setRejecting] = useState<Post | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const reload = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["posts"] }), queryClient.invalidateQueries({ queryKey: ["pending-actions"] })]);
  const views = (Object.keys(FEED_VIEWS) as FeedView[]).filter((v) => canModerate || v === "feed" || v === "mine");

  const moderate = async (post: Post, action: string, why?: string) => {
    setBusy(true);
    const { error } = await supabase.rpc("moderate_post", { _post_id: post.id, _action: action, _reason: why });
    setBusy(false);
    if (error) toast.error("Could not update the post");
    setRejecting(null);
    await reload();
  };
  const remove = async () => {
    const post = removing!;
    setRemoving(null);
    const { data, error } = await supabase.from("posts").delete().eq("id", post.id).select("id");
    if (error || !data.length) return void toast.error("Could not delete the post");
    void removeFeedFiles(post.post_media.map((m) => m.path));
    await reload();
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Feed</h1>
          <NewPostDialog><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />Post</Button></NewPostDialog>
        </div>
        <nav aria-label="Posts shown" className="flex justify-between border-b border-border sm:justify-start sm:gap-6">
          {views.map((key) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setParams(key === "feed" ? {} : { view: key }, { replace: true })}
              className={cn("min-h-11 min-w-11 border-b-2 text-sm font-medium transition-colors", view === key ? "border-crimson text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {FEED_VIEWS[key]}
            </button>
          ))}
        </nav>
        {isLoading ? <div className="aspect-[4/5] animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" />
          : isError ? <div role="alert" className="flex items-center justify-between py-4"><p className="font-medium">Could not load posts</p><Button variant="outline" className="h-11" onClick={() => refetch()}>Retry</Button></div>
          : !posts?.length ? <p className="py-8 text-muted-foreground">{EMPTY[view]}</p>
          : (
            <ul className="space-y-8">
              {posts.map((p) => {
                const mine = p.author_id === user?.id;
                return (
                  <li key={p.id}>
                    <article className="space-y-2">
                      <div className="flex min-h-11 items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="flex items-center gap-1.5 font-body text-base font-semibold"><span className="truncate">{personById(people, p.author_id)?.full_name ?? "Former member"}</span>
                            {p.featured && <Star className="h-4 w-4 shrink-0 fill-current text-gold" aria-label="Featured" />}</h2>
                          <p className="text-sm text-muted-foreground">{[formatIn(p.created_at, activeChapter!.timezone, { month: "short", day: "numeric" }), STATUS[p.status]].filter(Boolean).join(" · ")}</p>
                        </div>
                        {(mine || canModerate) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Post options"><MoreVertical className="h-5 w-5" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-[180px]">
                              {canModerate && p.status === "approved" && <DropdownMenuItem className="min-h-11" onSelect={() => moderate(p, p.featured ? "unfeature" : "feature")}>{p.featured ? "Remove from Home" : "Feature on Home"}</DropdownMenuItem>}
                              {canModerate && p.status === "approved" && <DropdownMenuItem className="min-h-11" onSelect={() => moderate(p, "archive")}>Archive</DropdownMenuItem>}
                              {canModerate && (p.status === "archived" || p.status === "rejected") && <DropdownMenuItem className="min-h-11" onSelect={() => moderate(p, "approve")}>Publish</DropdownMenuItem>}
                              <DropdownMenuItem className="min-h-11 text-destructive" onSelect={() => setRemoving(p)}>Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                      <PostMedia post={p} url={url} posts={posts} />
                      {p.achievement && <p className="flex items-center gap-1.5 text-sm font-medium text-gold"><Trophy className="h-4 w-4" aria-hidden="true" />Achievement</p>}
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
            <div className="space-y-1.5"><Label htmlFor="reject-reason">Reason (optional)</Label><Input id="reject-reason" className="h-11" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
            <Button type="submit" className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90" disabled={busy}>Reject</Button>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete this post?</AlertDialogTitle><AlertDialogDescription>Its photos and videos are deleted too. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default Feed;
