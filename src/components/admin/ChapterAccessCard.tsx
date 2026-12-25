import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

const QUERY_KEY = ["chapter-access"];

/** Join code and join requests. Chapter admins only; RLS enforces it. */
export function ChapterAccessCard() {
  const queryClient = useQueryClient();

  const { data, error } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const id = activeChapterId();
      const [code, chapter, pending] = await Promise.all([
        supabase.rpc("get_chapter_join_code", { _chapter_id: id }),
        supabase.from("chapters").select("join_requires_approval").eq("id", id).single(),
        supabase.from("chapter_memberships").select("id, user_id").eq("chapter_id", id).eq("status", "pending"),
      ]);
      const failed = code.error ?? chapter.error ?? pending.error;
      if (failed) throw failed;
      const ids = (pending.data ?? []).map((m) => m.user_id);
      const profiles = ids.length ? await supabase.from("profiles").select("user_id, full_name, email").in("user_id", ids) : { data: [], error: null };
      if (profiles.error) throw profiles.error;
      return {
        code: code.data,
        requiresApproval: chapter.data?.join_requires_approval ?? false,
        pending: (pending.data ?? []).map((m) => ({ id: m.id, profile: profiles.data?.find((p) => p.user_id === m.user_id) })),
      };
    },
  });

  const act = useMutation({
    mutationFn: async ({ action }: { action: () => PromiseLike<{ error: { message: string } | null }>; done: string }) => {
      const { error: actionError } = await action();
      if (actionError) throw new Error(actionError.message);
    },
    onSuccess: (_, { done }) => {
      toast.success(done);
      for (const key of [QUERY_KEY, ["all-profiles"], ["all-user-roles"]]) void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: () => toast.error("That didn't save. Try again."),
  });

  if (error) return <p role="alert" className="text-sm text-destructive">Couldn't load the join code.</p>;
  if (!data) return null;

  return (
    <section aria-label="Joining" className="rounded-lg border border-border p-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Join code</span>
        <code className="text-lg tracking-widest">{data.code}</code>
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          aria-label="Copy join code"
          onClick={() =>
            navigator.clipboard.writeText(data.code ?? "").then(
              () => toast.success("Join code copied"),
              () => toast.error("Couldn't copy the code"),
            )
          }
        >
          <Copy className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          aria-label="Replace join code"
          disabled={act.isPending}
          onClick={() => {
            if (!window.confirm("Replace the join code? The current one stops working.")) return;
            act.mutate({ done: "Join code replaced", action: () => supabase.rpc("rotate_chapter_join_code", { _chapter_id: activeChapterId() }) });
          }}
        >
          <RefreshCw className="w-4 h-4" />
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <Switch
          id="requires-approval"
          checked={data.requiresApproval}
          disabled={act.isPending}
          onCheckedChange={(on) =>
            act.mutate({
              done: "Saved",
              action: () => supabase.from("chapters").update({ join_requires_approval: on }).eq("id", activeChapterId()),
            })
          }
        />
        <Label htmlFor="requires-approval">Approve new members</Label>
      </div>
      {data.pending.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {data.pending.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate font-medium">{m.profile?.full_name ?? "New member"}</p>
                <p className="truncate text-sm text-muted-foreground">{m.profile?.email}</p>
              </div>
              <Button
                className="h-11"
                disabled={act.isPending}
                onClick={() =>
                  act.mutate({ done: "Approved", action: () => supabase.from("chapter_memberships").update({ status: "active" }).eq("id", m.id) })
                }
              >
                Approve
              </Button>
              <Button
                variant="ghost"
                className="h-11"
                disabled={act.isPending}
                onClick={() => act.mutate({ done: "Declined", action: () => supabase.from("chapter_memberships").delete().eq("id", m.id) })}
              >
                Decline
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
