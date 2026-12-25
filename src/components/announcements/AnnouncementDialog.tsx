import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import type { Announcement } from "@/lib/announcements";
import { formatIn } from "@/lib/time";

interface Values { title: string; message: string; link: string; pinned: boolean; show: string }
const DAYS: [string, string][] = [["1", "For 1 day"], ["3", "For 3 days"], ["7", "For 1 week"], ["30", "For 30 days"]];

function AnnouncementForm({ announcement, onDone }: { announcement?: Announcement; onDone: () => void }) {
  const { user, activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<Values>({
    defaultValues: { title: announcement?.title ?? "", message: announcement?.message ?? "", link: announcement?.link ?? "", pinned: announcement?.pinned ?? false, show: announcement?.show_until ? "keep" : "read" },
  });

  const save = handleSubmit(async (v) => {
    const show_until = v.show === "read" ? null : v.show === "keep" ? announcement!.show_until : new Date(Date.now() + Number(v.show) * 86_400_000).toISOString();
    const row = { title: v.title.trim(), message: v.message.trim(), link: v.link.trim() || null, pinned: v.pinned, show_until };
    const { error } = announcement
      ? await supabase.from("announcements").update(row).eq("id", announcement.id)
      : await supabase.from("announcements").insert({ ...row, chapter_id: activeChapterId(), created_by: user!.id });
    if (error) return void toast.error(error.code === "42501" ? "You don't have permission to post announcements" : "Could not save the announcement");
    await queryClient.invalidateQueries({ queryKey: ["announcements"] });
    toast.success(announcement ? "Announcement saved" : "Announcement posted");
    onDone();
  });
  const aria = (field: keyof Values) => ({ id: `announcement-${field}`, "aria-invalid": !!errors[field], "aria-describedby": errors[field] ? `announcement-${field}-error` : undefined });
  const problem = (field: keyof Values) => errors[field] && <p id={`announcement-${field}-error`} role="alert" className="text-sm text-destructive">{errors[field]?.message}</p>;

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="announcement-title">Title</Label>
        <Input {...aria("title")} className="h-11" maxLength={200} {...register("title", { validate: (v) => !!v.trim() || "Enter a title" })} />
        {problem("title")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="announcement-message">Message</Label>
        <Textarea {...aria("message")} rows={6} maxLength={2000} {...register("message", { validate: (v) => !!v.trim() || "Enter a message" })} />
        {problem("message")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="announcement-link">Link (optional)</Label>
        <Input {...aria("link")} className="h-11" inputMode="url" placeholder="https://"
          {...register("link", { validate: (v) => !v.trim() || /^https:\/\/\S+$/i.test(v.trim()) || /^\/[^/]/.test(v.trim()) || "Use a full https:// link" })} />
        {problem("link")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="announcement-show">Show on Home</Label>
        <select id="announcement-show" className="h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" {...register("show")}>
          {announcement?.show_until && <option value="keep">Until {formatIn(announcement.show_until, activeChapter!.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</option>}
          <option value="read">Until each member opens it</option>
          {DAYS.map(([days, label]) => <option key={days} value={days}>{label}</option>)}
        </select>
      </div>
      <div className="flex min-h-11 items-center justify-between">
        <Label htmlFor="announcement-pinned">Pin to the top</Label>
        <Switch id="announcement-pinned" checked={watch("pinned")} onCheckedChange={(on) => setValue("pinned", on)} />
      </div>
      <Button type="submit" disabled={isSubmitting} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">
        {isSubmitting ? "Saving…" : announcement ? "Save" : "Post and notify everyone"}
      </Button>
    </form>
  );
}

/** Opens from its child, or is controlled by `onClose` when there is none. */
export function AnnouncementDialog({ children, announcement, onClose }: { children?: ReactNode; announcement?: Announcement; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const change = (next: boolean) => { setOpen(next); if (!next) onClose?.(); };
  return (
    <Dialog open={children ? open : true} onOpenChange={change}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{announcement ? "Edit announcement" : "New announcement"}</DialogTitle>
          <DialogDescription className="sr-only">Announcement details</DialogDescription>
        </DialogHeader>
        <AnnouncementForm announcement={announcement} onDone={() => change(false)} />
      </DialogContent>
    </Dialog>
  );
}
