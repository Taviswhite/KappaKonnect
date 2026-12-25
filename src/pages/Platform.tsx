import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowLeft, Copy, Plus, X } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import NotFound from "./NotFound";

type Chapter = Database["public"]["Functions"]["list_platform_chapters"]["Returns"][number];
type CreateResult = { status: "created" | "exists" | "similar"; chapter_id: string; name: string };
type Fields = { name: string; type: string; university: string; location: string };

const EMPTY: Fields = { name: "", type: "undergraduate", university: "", location: "" };
const QUERY_KEY = ["platform-chapters"];

function ChapterFields({ value, onChange }: { value: Fields; onChange: (next: Fields) => void }) {
  const set = (patch: Partial<Fields>) => onChange({ ...value, ...patch });
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="chapter-name">Chapter name</Label>
        <Input id="chapter-name" value={value.name} maxLength={120} required placeholder="Xi" onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="chapter-type">Type</Label>
        <select
          id="chapter-type"
          value={value.type}
          onChange={(e) => set({ type: e.target.value })}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="undergraduate">Undergraduate</option>
          <option value="alumni">Alumni</option>
        </select>
      </div>
      {value.type === "undergraduate" && (
        <div className="space-y-2">
          <Label htmlFor="chapter-university">University</Label>
          <Input id="chapter-university" value={value.university} maxLength={160} required onChange={(e) => set({ university: e.target.value })} />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="chapter-location">Location (optional)</Label>
        <Input id="chapter-location" value={value.location} maxLength={160} onChange={(e) => set({ location: e.target.value })} />
      </div>
    </>
  );
}

function CreateChapterDialog({ onClose, onOpenExisting }: { onClose: () => void; onOpenExisting: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState(EMPTY);
  const [match, setMatch] = useState<CreateResult | null>(null);

  const create = useMutation({
    mutationFn: async (confirm: boolean) => {
      const { data, error } = await supabase.rpc("create_chapter", {
        _name: fields.name,
        _chapter_type: fields.type,
        _university: fields.university || undefined,
        _location: fields.location || undefined,
        _confirm_distinct: confirm,
      });
      if (error) throw error;
      return data as CreateResult;
    },
    onSuccess: (result) => {
      if (result.status !== "created") {
        setMatch(result);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(`${result.name} created`);
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Create chapter</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            create.mutate(false);
          }}
        >
          <ChapterFields
            value={fields}
            onChange={(next) => {
              setFields(next);
              setMatch(null);
            }}
          />
          {match && (
            <div role="alert" className="rounded-md border border-accent/40 p-3 space-y-3 text-sm">
              <p>{match.status === "exists" ? `This chapter already exists as ${match.name}.` : `This looks like ${match.name}.`}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="h-11" onClick={() => onOpenExisting(match.chapter_id)}>
                  Open {match.name}
                </Button>
                {match.status === "similar" && (
                  <Button type="button" variant="ghost" className="h-11" disabled={create.isPending} onClick={() => create.mutate(true)}>
                    It's a different chapter
                  </Button>
                )}
              </div>
            </div>
          )}
          <Button type="submit" className="w-full h-11" disabled={create.isPending || !!match}>
            {create.isPending ? "Creating…" : "Create"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageChapterDialog({ chapter, onClose }: { chapter: Chapter; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { refreshChapters } = useAuth();
  const [fields, setFields] = useState<Fields>({
    name: chapter.name,
    type: chapter.chapter_type,
    university: chapter.university ?? "",
    location: chapter.location ?? "",
  });
  const [alias, setAlias] = useState("");
  const [email, setEmail] = useState("");
  const [confirmOff, setConfirmOff] = useState(false);
  const active = chapter.status === "active";

  const run = useMutation({
    mutationFn: async ({ action }: { action: () => PromiseLike<{ error: { message: string } | null }>; done: string }) => {
      const { error } = await action();
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_, { done }) => {
      toast.success(done);
      setAlias("");
      setEmail("");
      // Names and access may have changed for the owner's own memberships too.
      await refreshChapters();
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const id = chapter.id;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{chapter.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-6">
          <form
            className="space-y-4"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              run.mutate({
                done: "Saved",
                action: () =>
                  supabase.rpc("update_chapter_identity", {
                    _chapter_id: id,
                    _name: fields.name,
                    _chapter_type: fields.type,
                    _university: fields.university || undefined,
                    _location: fields.location || undefined,
                  }),
              });
            }}
          >
            <ChapterFields value={fields} onChange={setFields} />
            <Button type="submit" className="h-11" disabled={run.isPending}>
              Save
            </Button>
          </form>

          <form
            className="space-y-2 border-t border-border pt-4"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              run.mutate({ done: "Alias added", action: () => supabase.rpc("add_chapter_alias", { _chapter_id: id, _alias: alias }) });
            }}
          >
            <Label htmlFor="chapter-alias">Aliases and former names</Label>
            {chapter.aliases.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {chapter.aliases.map((a) => (
                  <li key={a} className="flex items-center rounded-md border border-border pl-3 text-sm">
                    {a}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${a}`}
                      className="h-11 w-11"
                      onClick={() =>
                        run.mutate({ done: "Alias removed", action: () => supabase.rpc("remove_chapter_alias", { _chapter_id: id, _alias: a }) })
                      }
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <Input id="chapter-alias" value={alias} maxLength={120} onChange={(e) => setAlias(e.target.value)} />
              <Button type="submit" variant="outline" disabled={run.isPending || !alias.trim()}>
                Add
              </Button>
            </div>
          </form>

          <form
            className="space-y-2 border-t border-border pt-4"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              run.mutate({ done: "Admin added", action: () => supabase.rpc("assign_chapter_admin", { _chapter_id: id, _email: email }) });
            }}
          >
            <Label htmlFor="chapter-admin">Admins</Label>
            {chapter.admins.length > 0 && <p className="text-sm">{chapter.admins.join(", ")}</p>}
            <div className="flex gap-2">
              <Input id="chapter-admin" type="email" placeholder="Account email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Button type="submit" variant="outline" disabled={run.isPending || !email.trim()}>
                Add
              </Button>
            </div>
          </form>

          <div className="border-t border-border pt-4">
            {active ? (
              <Button variant="destructive" className="h-11" disabled={run.isPending} onClick={() => setConfirmOff(true)}>
                Deactivate
              </Button>
            ) : (
              <Button
                className="h-11"
                disabled={run.isPending}
                onClick={() =>
                  run.mutate({ done: "Activated", action: () => supabase.rpc("set_chapter_status", { _chapter_id: id, _status: "active" }) })
                }
              >
                Activate
              </Button>
            )}
          </div>
        </div>
        <AlertDialog open={confirmOff} onOpenChange={setConfirmOff}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Deactivate {chapter.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                All {chapter.active_members} members lose access until you activate it again. Nothing is deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  run.mutate({ done: "Deactivated", action: () => supabase.rpc("set_chapter_status", { _chapter_id: id, _status: "suspended" }) })
                }
              >
                Deactivate
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

const Platform = () => {
  const { isPlatformOwner } = useAuth();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data: chapters, error, isLoading, refetch } = useQuery({
    queryKey: QUERY_KEY,
    enabled: isPlatformOwner,
    queryFn: async () => {
      const { data, error: rpcError } = await supabase.rpc("list_platform_chapters");
      if (rpcError) throw rpcError;
      return data;
    },
  });

  if (!isPlatformOwner) return <NotFound />;
  const selected = chapters?.find((c) => c.id === openId);

  return (
    <main className="min-h-screen bg-background p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="icon" className="h-11 w-11" aria-label="Back to home">
            <Link to="/">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <h1 className="text-2xl font-display font-bold flex-1">Chapters</h1>
          <Button className="h-11" onClick={() => setCreating(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Create chapter
          </Button>
        </div>

        {isLoading && <p role="status" className="text-sm text-muted-foreground">Loading…</p>}
        {error && (
          <div role="alert" className="flex items-center gap-3 text-sm">
            <span>Couldn't load chapters.</span>
            <Button variant="outline" className="h-11" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}

        <ul className="divide-y divide-border border-y border-border">
          {chapters?.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-semibold truncate">
                  {c.name}
                  {c.status !== "active" && <span className="ml-2 text-xs font-normal text-destructive">Inactive</span>}
                </p>
                <p className="text-sm text-muted-foreground truncate">
                  {[c.university ?? c.location, `${c.active_members} members`, c.pending_members ? `${c.pending_members} pending` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Button
                variant="ghost"
                className="h-11 font-mono"
                aria-label={`Copy join code for ${c.name}`}
                onClick={() =>
                  navigator.clipboard.writeText(c.join_code).then(
                    () => toast.success("Join code copied"),
                    () => toast.error("Couldn't copy the code"),
                  )
                }
              >
                {c.join_code}
                <Copy className="w-4 h-4 ml-2" aria-hidden="true" />
              </Button>
              <Button variant="outline" className="h-11" aria-label={`Manage ${c.name}`} onClick={() => setOpenId(c.id)}>
                Manage
              </Button>
            </li>
          ))}
        </ul>
      </div>
      {creating && (
        <CreateChapterDialog
          onClose={() => setCreating(false)}
          onOpenExisting={(id) => {
            setCreating(false);
            setOpenId(id);
          }}
        />
      )}
      {selected && <ManageChapterDialog key={selected.id} chapter={selected} onClose={() => setOpenId(null)} />}
    </main>
  );
};

export default Platform;
