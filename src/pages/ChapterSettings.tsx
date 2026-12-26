import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RenameDialog } from "@/components/chapters/RenameDialog";
import { Titles } from "@/components/chapters/Titles";
import { AboutForm } from "@/components/chapters/AboutForm";
import { ChapterAccessCard } from "@/components/admin/ChapterAccessCard";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useCommittees } from "@/lib/committees";
import { personById, useDirectory } from "@/lib/directory";
import { useCan } from "@/lib/permissions";
import { timeZones } from "@/lib/time";

const selectClass = "field";

function EventRules() {
  const { refreshChapters } = useAuth();
  const [saving, setSaving] = useState(false);
  const { data } = useQuery({
    queryKey: ["chapter-rules"],
    queryFn: async () => {
      const { data, error } = await supabase.from("chapters").select("timezone, attendance_threshold, guest_retention_days").eq("id", activeChapterId()).single();
      if (error) throw error;
      return data;
    },
  });
  if (!data) return <div className="h-48 animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" />;

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaving(true);
    const { data: saved, error } = await supabase.from("chapters").update({
      timezone: String(form.get("timezone")), attendance_threshold: Number(form.get("threshold")), guest_retention_days: Number(form.get("retention")),
    }).eq("id", activeChapterId()).select("id");
    setSaving(false);
    if (error || !saved.length) return void toast.error("Could not save");
    toast.success("Saved");
    // New events start in the chapter's zone, which lives with the session.
    await refreshChapters();
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="timezone">Time zone</Label>
        <select id="timezone" name="timezone" defaultValue={data.timezone} className={selectClass}>
          {[...new Set([data.timezone, ...timeZones()])].map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="threshold">Low attendance below (%)</Label>
          <Input id="threshold" name="threshold" type="number" inputMode="numeric" min={0} max={100} required defaultValue={data.attendance_threshold} /></div>
        <div className="space-y-1.5"><Label htmlFor="retention">Delete guest details after (days)</Label>
          <Input id="retention" name="retention" type="number" inputMode="numeric" min={1} max={1095} required defaultValue={data.guest_retention_days} /></div>
      </div>
      <Button type="submit" disabled={saving} className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90">{saving ? "Saving…" : "Save"}</Button>
    </form>
  );
}

function Committees() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const { data: people = [] } = useDirectory();
  const members = people.filter((p) => p.key.startsWith("m:") && p.role !== "alumni");
  const nameOf = (id: string) => personById(people, id)?.full_name ?? "Member";
  const { data: committees, isError, refetch } = useCommittees();
  const run = async (action: PromiseLike<{ error: { code?: string } | null }>, failure = "Could not save") => {
    const { error } = await action;
    if (error) toast.error(error.code === "23505" ? "That name is already used" : failure);
    await Promise.all([queryClient.invalidateQueries({ queryKey: ["committees"] }), queryClient.invalidateQueries({ queryKey: ["directory"] })]);
    return !error;
  };

  if (isError) return <div role="alert" className="flex items-center justify-between"><p>Could not load committees</p><Button variant="outline" className="h-11" onClick={() => refetch()}>Retry</Button></div>;
  return (
    <div className="space-y-4">
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(supabase.from("committees").insert({ chapter_id: activeChapterId(), name: name.trim() }))) setName(""); }}>
        <Input aria-label="New committee name" placeholder="New committee" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" className="h-11" disabled={!name.trim()}><Plus className="mr-1 h-4 w-4" />Add</Button>
      </form>
      {committees?.map((c) => (
        <section key={c.id} aria-label={c.name} className="panel">
          <div className="flex items-center justify-between border-b border-border pl-4">
            <h3 className="text-base font-semibold">{c.name}</h3>
            <span className="ml-auto" /><Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Rename ${c.name}`} onClick={() => setRenaming(c)}><Pencil className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Delete ${c.name}`} onClick={() => setRemoving(c)}><Trash2 className="h-4 w-4" /></Button>
          </div>
          <ul className="divide-y divide-border px-4">
            {[...c.committee_members].sort((a, b) => Number(b.is_chair) - Number(a.is_chair) || nameOf(a.user_id).localeCompare(nameOf(b.user_id))).map((m) => (
              <li key={m.user_id} className="flex min-h-12 items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{nameOf(m.user_id)}</span>
                <Button variant="ghost" className="h-11 px-3" aria-pressed={m.is_chair}
                  onClick={() => run(supabase.from("committee_members").update({ is_chair: !m.is_chair }).eq("committee_id", c.id).eq("user_id", m.user_id))}>
                  {m.is_chair ? <span className="font-semibold text-brand">Chair</span> : "Make chair"}
                </Button>
                <Button variant="ghost" className="h-11 px-3 text-muted-foreground" aria-label={`Remove ${nameOf(m.user_id)} from ${c.name}`}
                  onClick={() => run(supabase.from("committee_members").delete().eq("committee_id", c.id).eq("user_id", m.user_id))}>Remove</Button>
              </li>
            ))}
          </ul>
          <div className="p-3">
            <select aria-label={`Add someone to ${c.name}`} value="" className={selectClass}
              onChange={(e) => run(supabase.from("committee_members").insert({ committee_id: c.id, user_id: e.target.value }))}>
              <option value="">Add a member</option>
              {members.filter((p) => !c.committee_members.some((m) => m.user_id === p.user_id)).map((p) => <option key={p.key} value={p.user_id!}>{p.full_name}</option>)}
            </select>
          </div>
        </section>
      ))}
      {renaming && <RenameDialog what="committee" name={renaming.name} onClose={() => setRenaming(null)} onSave={(next) => run(supabase.from("committees").update({ name: next }).eq("id", renaming.id))} />}
      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete {removing?.name}?</AlertDialogTitle><AlertDialogDescription>Its member list is deleted. Its events and tasks stay. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { void run(supabase.from("committees").delete().eq("id", removing!.id), "Could not delete the committee"); setRemoving(null); }}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const ChapterSettings = () => {
  const { hasRole } = useAuth();
  const canManageMembers = useCan("manage_members");
  const isAdmin = hasRole("admin");
  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-8">
        {isAdmin && <section className="space-y-2"><h2 className="section-title">About</h2><div className="panel p-4"><AboutForm /></div></section>}
        {isAdmin && <section className="space-y-2"><h2 className="section-title">Joining</h2><ChapterAccessCard /></section>}
        {isAdmin && <section className="space-y-2"><h2 className="section-title">Events and attendance</h2><div className="panel p-4"><EventRules /></div></section>}
        {canManageMembers && <section className="space-y-2"><h2 className="section-title">Committees</h2><Committees /></section>}
        {canManageMembers && <section className="space-y-2"><h2 className="section-title">Titles</h2><Titles /></section>}
      </div>
    </AppLayout>
  );
};

export default ChapterSettings;
