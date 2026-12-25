import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { removeFeedFiles, type Post } from "@/lib/feed";

/** Asks first, then deletes the post and its files. `children` is the button. */
export function DeletePost({ post, onDeleted, children }: { post: Post; onDeleted?: () => void; children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = async () => {
    const { data, error } = await supabase.from("posts").delete().eq("id", post.id).select("id");
    if (error || !data.length) return void toast.error("Could not delete the post");
    void removeFeedFiles(post.post_media.map((m) => m.path));
    onDeleted?.();
    await queryClient.invalidateQueries({ queryKey: ["posts"] });
  };
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Delete this post?</AlertDialogTitle><AlertDialogDescription>Its photos and videos are deleted too. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
