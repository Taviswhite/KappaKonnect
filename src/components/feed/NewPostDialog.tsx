import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { FEED_ACCEPT, MAX_FILES, fileProblem, submitPost } from "@/lib/feed";

export function NewPostDialog({ children, event }: { children: ReactNode; event?: { id: string; title: string } }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const [achievement, setAchievement] = useState(false);
  const busy = done !== null;

  const add = (chosen: File[]) => {
    const problem = chosen.map(fileProblem).find(Boolean) ?? (files.length + chosen.length > MAX_FILES ? `Add up to ${MAX_FILES} at a time` : null);
    if (problem) return void toast.error(problem);
    setFiles((f) => [...f, ...chosen]);
  };
  const send = async () => {
    setDone(0);
    try {
      await submitPost(files, caption, user!.id, setDone, { eventId: event?.id, achievement });
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      toast.success("Sent for approval");
      setFiles([]);
      setCaption("");
      setAchievement(false);
      setOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDone(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{event ? `Photos of ${event.title}` : "New post"}</DialogTitle>
          <DialogDescription>Chapter leaders approve posts before anyone else sees them.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-input font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />Add photos or videos
            <input type="file" multiple accept={FEED_ACCEPT} disabled={busy} className="sr-only" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </label>
          {files.length > 0 && (
            <ul className="divide-y divide-border border-y border-border">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex min-h-11 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
                  <Button type="button" variant="ghost" size="icon" className="h-11 w-11" disabled={busy} aria-label={`Remove ${f.name}`} onClick={() => setFiles((all) => all.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )}
          {files.some((f) => f.type.startsWith("video/")) && <p className="text-sm text-muted-foreground">A video file can include where it was filmed. Location is removed from photos.</p>}
          <div className="space-y-1.5">
            <Label htmlFor="post-caption">Caption</Label>
            <Textarea id="post-caption" rows={3} maxLength={2000} disabled={busy} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>
          {!event && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[hsl(var(--crimson))]" disabled={busy} checked={achievement} onChange={(e) => setAchievement(e.target.checked)} />This is an achievement</label>}
          <Button type="submit" disabled={busy || !files.length} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">
            {busy ? `Uploading ${Math.min(done + 1, files.length)} of ${files.length}…` : "Send for approval"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
