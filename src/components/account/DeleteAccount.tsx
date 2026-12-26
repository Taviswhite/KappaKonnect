import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";

/** Also offered to people without a chapter, who cannot open Settings. `children` is the button. */
export function DeleteAccount({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>("delete-account", { body: {} });
    if (error || !data?.ok) {
      setBusy(false);
      // The function explains itself in the reply, which the client keeps aside for anything but success.
      const reply = await (error as { context?: Response } | null)?.context?.json?.().catch(() => null) as { error?: string } | null;
      return void toast.error(reply?.error ?? data?.error ?? "Could not delete your account. Please try again.");
    }
    await supabase.auth.signOut().catch(() => undefined);
    window.location.assign("/auth");
  };
  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p><strong className="text-foreground">Deleted:</strong> your sign-in, profile, photo, alumni details, posts, comments, jobs, private documents, RSVPs, attendance and violations.</p>
              <p><strong className="text-foreground">Kept, without your name:</strong> events, tasks and announcements you made, documents and task files you shared, and the chapter's activity log.</p>
              <p>This cannot be undone.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete"}</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
