import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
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
import { useDirectory } from "@/lib/directory";
import { useCan } from "@/lib/permissions";
import { timeZones } from "@/lib/time";

const selectClass = "h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";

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
          <Input id="threshold" name="threshold" type="number" inputMode="numeric" className="h-11" min={0} max={100} required defaultValue={data.attendance_threshold} /></div>
        <div className="space-y-1.5"><Label htmlFor="retention">Delete guest details after (days)</Label>
          <Input id="retention" name="retention" type="number" inputMode="numeric" className="h-11" min={1} max={1095} required defaultValue={data.guest_retention_days} /></div>
      </div>
      <Button type="submit" disabled={saving} className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90">{saving ? "Saving…" : "Save"}</Button>
    </form>
  );
}

function Committees() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const { data: people = [] } = useDirectory();
  const members = people.filter((p) => p.key.startsWith("m:") && p.role !== "alumni");
  const nameOf = (id: string) => people.find((p) => p.user_id === id)?.full_name ?? "Member";
  const { data: committees, isError, refetch } = useQuery({
    queryKey: ["committees", "with-members"],
    queryFn: async () => {
      const { data, error } = await supabase.from("committees").select("id, name, committee_members(user_id, is_chair)").eq("chapter_id", activeChapterId()).order("name");
      if (error) throw error;
      return data;
    },
  });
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
        <Input aria-label="New committee name" placeholder="New committee" className="h-11" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" className="h-11" disabled={!name.trim()}><Plus className="mr-1 h-4 w-4" />Add</Button>
      </form>
      {committees?.map((c) => (
        <section key={c.id} aria-label={c.name} className="rounded-lg border border-border">
          <div className="flex items-center justify-between border-b border-border pl-4">
            <h3 className="text-base font-semibold">{c.name}</h3>
            <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Delete ${c.name}`} onClick={() => setRemoving(c)}><Trash2 className="h-4 w-4" /></Button>
          </div>
          <ul className="divide-y divide-border px-4">
            {[...c.committee_members].sort((a, b) => Number(b.is_chair) - Number(a.is_chair) || nameOf(a.user_id).localeCompare(nameOf(b.user_id))).map((m) => (
              <li key={m.user_id} className="flex min-h-12 items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{nameOf(m.user_id)}</span>
                <Button variant="ghost" className="h-11 px-3" aria-pressed={m.is_chair}
                  onClick={() => run(supabase.from("committee_members").update({ is_chair: !m.is_chair }).eq("committee_id", c.id).eq("user_id", m.user_id))}>
                  {m.is_chair ? <span className="font-semibold text-gold">Chair</span> : "Make chair"}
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
        <div>
          <Button variant="ghost" className="-ml-3 h-11" asChild><Link to="/admin"><ArrowLeft className="mr-2 h-5 w-5" />Administration</Link></Button>
          <h1 className="text-2xl font-bold">Chapter settings</h1>
        </div>
        {isAdmin && <section className="space-y-4"><h2 className="border-b-2 border-crimson py-2 text-base font-semibold">Joining</h2><ChapterAccessCard /></section>}
        {isAdmin && <section className="space-y-4"><h2 className="border-b-2 border-crimson py-2 text-base font-semibold">Events and attendance</h2><EventRules /></section>}
        {canManageMembers && <section className="space-y-4"><h2 className="border-b-2 border-crimson py-2 text-base font-semibold">Committees</h2><Committees /></section>}
      </div>
    </AppLayout>
  );
};

export default ChapterSettings;
