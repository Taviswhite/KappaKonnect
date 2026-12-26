import { useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { BLOCK_KEYS, useBlocked } from "@/lib/safety";

export function BlockButton({ userId, name, className }: { userId: string; name: string; className?: string }) {
  const queryClient = useQueryClient();
  const { data: blocked } = useBlocked();
  if (!blocked) return null;
  const run = async (action: PromiseLike<{ error: { code: string } | null }>, done: string) => {
    const { error } = await action;
    if (error && error.code !== "23505") return void toast.error("Could not save");
    toast.success(done);
    await Promise.all(BLOCK_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  if (blocked.includes(userId)) {
    return <Button variant="outline" className={className} onClick={() => run(supabase.from("member_blocks").delete().eq("blocked", userId), `${name} is unblocked`)}>Unblock</Button>;
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button variant="outline" className={className}><Ban />Block</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Block {name}?</AlertDialogTitle><AlertDialogDescription>You won't see their posts, jobs or comments, and neither of you can ask the other for mentorship. They are not told. You can undo this in Settings.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => run(supabase.from("member_blocks").insert({ blocked: userId }), `${name} is blocked`)}>Block</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
