import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { personById, useDirectory } from "@/lib/directory";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const selectClass = "h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";

const Violations = () => {
  const { user, activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const { data: people = [] } = useDirectory();
  const [resolved, setResolved] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ user_id: "", violation_type: "", description: "", severity: "medium" });
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["violations", activeChapter?.id, resolved],
    queryFn: async () => {
      const query = supabase.from("violations").select("*").eq("chapter_id", activeChapterId());
      const { data, error } = await (resolved ? query.not("resolved_at", "is", null) : query.is("resolved_at", null)).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data;
    },
  });
  const run = async (action: PromiseLike<{ error: unknown }>, failure: string) => {
    setBusy(true);
    const { error } = await action;
    setBusy(false);
    if (error) toast.error(failure);
    await Promise.all([queryClient.invalidateQueries({ queryKey: ["violations"] }), queryClient.invalidateQueries({ queryKey: ["admin-waiting"] })]);
    return !error;
  };
  const check = async () => {
    setBusy(true);
    const { data: n, error } = await supabase.rpc("flag_violations", { _chapter_id: activeChapterId() });
    setBusy(false);
    if (error) return void toast.error("Could not check the records");
    toast.success(n ? `${n} added` : "Nothing new");
    await queryClient.invalidateQueries({ queryKey: ["violations"] });
  };
  const add = async () => {
    const ok = await run(supabase.from("violations").insert({ ...form, violation_type: form.violation_type.trim(), description: form.description.trim() || null, chapter_id: activeChapterId(), created_by: user!.id }), "Could not add the violation");
    if (ok) { setOpen(false); setForm({ user_id: "", violation_type: "", description: "", severity: "medium" }); }
  };
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <Button variant="ghost" className="-ml-3 h-11" asChild><Link to="/admin"><ArrowLeft className="mr-2 h-5 w-5" />Administration</Link></Button>
          <div className="flex min-h-11 items-center justify-between gap-2"><h1 className="text-2xl font-bold">Violations</h1>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />Add</Button></DialogTrigger>
              <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-w-md">
                <DialogHeader><DialogTitle>Add a violation</DialogTitle><DialogDescription className="sr-only">Violation details</DialogDescription></DialogHeader>
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void add(); }}>
                  <div className="space-y-1.5"><Label htmlFor="v-member">Member</Label><select id="v-member" required className={selectClass} value={form.user_id} onChange={set("user_id")}><option value="">Choose a member</option>{people.filter((p) => p.key.startsWith("m:") && p.role !== "alumni").map((p) => <option key={p.key} value={p.user_id!}>{p.full_name}</option>)}</select></div>
                  <div className="space-y-1.5"><Label htmlFor="v-type">Reason</Label><Input id="v-type" required className="h-11" maxLength={100} value={form.violation_type} onChange={set("violation_type")} /></div>
                  <div className="space-y-1.5"><Label htmlFor="v-severity">Severity</Label><select id="v-severity" className={selectClass} value={form.severity} onChange={set("severity")}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
                  <div className="space-y-1.5"><Label htmlFor="v-details">Details</Label><Textarea id="v-details" rows={3} maxLength={1000} value={form.description} onChange={set("description")} /></div>
                  <Button type="submit" disabled={busy || !form.user_id || !form.violation_type.trim()} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">Add</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <div className="flex items-center justify-between border-b border-border">
          <nav aria-label="Violations shown" className="flex gap-6">{[false, true].map((v) => <button key={String(v)} type="button" aria-pressed={resolved === v} onClick={() => setResolved(v)} className={cn("min-h-11 border-b-2 text-sm font-medium transition-colors", resolved === v ? "border-crimson text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{v ? "Resolved" : "Open"}</button>)}</nav>
          <Button variant="ghost" className="h-11" disabled={busy} onClick={check}>Check records</Button>
        </div>
        <HomeList items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty={resolved ? "None resolved" : "No open violations"}>
          {(v) => (
            <div className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1"><p className="font-semibold">{personById(people, v.user_id)?.full_name ?? "Former member"}</p><p className={cn("text-sm", v.severity === "high" ? "text-destructive" : "text-gold")}>{v.violation_type}</p>
                {v.description && <p className="break-words text-sm">{v.description}</p>}
                <p className="text-sm text-muted-foreground">{formatIn(v.created_at, activeChapter!.timezone, { month: "short", day: "numeric", year: "numeric" })}{v.resolved_at && ` · Resolved ${formatIn(v.resolved_at, activeChapter!.timezone, { month: "short", day: "numeric" })}`}</p></div>
              <Button variant="outline" className="h-11 shrink-0" disabled={busy} onClick={() => run(supabase.from("violations").update(v.resolved_at ? { resolved_at: null, resolved_by: null } : { resolved_at: new Date().toISOString(), resolved_by: user!.id }).eq("id", v.id), "Could not save")}>{v.resolved_at ? "Reopen" : "Resolve"}</Button>
            </div>
          )}
        </HomeList>
      </div>
    </AppLayout>
  );
};

export default Violations;
