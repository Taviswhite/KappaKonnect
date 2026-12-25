import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Pencil, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { RequirementDialog } from "@/components/requirements/RequirementDialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { downloadCsv } from "@/lib/csv";
import { personById, useDirectory } from "@/lib/directory";
import { useCan } from "@/lib/permissions";
import { REQUIREMENT_KINDS, amountLabel, statusLabel, useRequirements, useStandings, type Requirement, type Standing } from "@/lib/requirements";
import { formatIn, zonedInputToIso } from "@/lib/time";
import { cn } from "@/lib/utils";

type Kind = "credit" | "exempt" | "extend";

function PersonRecords({ r, s, name, onClose }: { r: Requirement; s: Standing; name: string; onClose: () => void }) {
  const { activeChapter } = useAuth();
  const zone = activeChapter!.timezone;
  const queryClient = useQueryClient();
  const { data: people = [] } = useDirectory();
  const [kind, setKind] = useState<Kind>(r.kind === "manual" ? "credit" : "exempt");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const { data: records = [] } = useQuery({
    queryKey: ["requirement-records", r.id, s.user_id],
    queryFn: async () => {
      const { data, error } = await supabase.from("requirement_records").select("*").eq("requirement_id", r.id).eq("user_id", s.user_id).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => Promise.all([["requirement-records"], ["requirement-standings"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const add = async () => {
    setSaving(true);
    const { error } = await supabase.from("requirement_records").insert({
      requirement_id: r.id, user_id: s.user_id, kind, note: note.trim(), ...(kind === "credit" ? { amount: Number(value) } : {}), ...(kind === "extend" ? { new_due_at: zonedInputToIso(`${value}T23:59`, zone) } : {}),
    });
    setSaving(false);
    if (error) return void toast.error("Could not save");
    setValue("");
    setNote("");
    await refresh();
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("requirement_records").delete().eq("id", id);
    if (error) toast.error("Could not remove");
    await refresh();
  };
  const kinds: [Kind, string][] = [...(r.kind === "manual" ? [["credit", "Credit"] as [Kind, string]] : []), ["exempt", "Exempt"], ["extend", "More time"]];
  const ready = note.trim().length >= 3 && (kind === "exempt" || (kind === "credit" ? Number(value) > 0 : !!value));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>{amountLabel(r, s.value === null ? null : Number(s.value))}. Changes are recorded with your name and reason.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <div role="group" aria-label="Change" className="flex gap-2">{kinds.map(([k, l]) => <Button key={k} type="button" variant="outline" aria-pressed={kind === k} onClick={() => { setKind(k); setValue(""); }} className={cn("h-11 flex-1", kind === k && "border-crimson bg-crimson text-crimson-foreground hover:bg-crimson/90 hover:text-crimson-foreground")}>{l}</Button>)}</div>
          {kind === "credit" && <div className="space-y-1.5"><Label htmlFor="record-amount">Amount{r.unit ? ` (${r.unit})` : ""}</Label><Input id="record-amount" type="number" inputMode="decimal" step="any" min={0} className="h-11" value={value} onChange={(e) => setValue(e.target.value)} /></div>}
          {kind === "extend" && <div className="space-y-1.5"><Label htmlFor="record-due">New due date</Label><Input id="record-due" type="date" className="h-11" value={value} onChange={(e) => setValue(e.target.value)} /></div>}
          <div className="space-y-1.5"><Label htmlFor="record-note">Reason</Label><Input id="record-note" className="h-11" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <Button type="submit" disabled={!ready || saving} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">Save</Button>
        </form>
        {records.length > 0 && (
          <ul className="divide-y divide-border border-t border-border">
            {records.map((x) => (
              <li key={x.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1"><p className="font-medium">{x.kind === "credit" ? `${x.amount} ${r.unit ?? "credited"}` : x.kind === "exempt" ? "Exempt" : `Due ${formatIn(x.new_due_at!, zone, { month: "short", day: "numeric" })}`}</p>
                  <p className="break-words text-sm text-muted-foreground">{x.note} · {personById(people, x.created_by)?.full_name ?? "Former member"}, {formatIn(x.created_at, zone, { month: "short", day: "numeric" })}</p></div>
                <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground" aria-label={`Remove: ${x.note}`} onClick={() => remove(x.id)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

const RequirementDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { activeChapter } = useAuth();
  const canManage = useCan("manage_requirements");
  const queryClient = useQueryClient();
  const { data: all, isLoading } = useRequirements();
  const { data: standings = [] } = useStandings(id);
  const { data: people = [] } = useDirectory();
  const [open, setOpen] = useState<string | null>(null);
  const r = all?.find((x) => x.id === id);
  if (!r || !canManage) return <AppLayout><div className="mx-auto max-w-3xl">{isLoading ? <div className="h-64 animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" /> : <><p className="py-6 text-lg font-semibold">Requirement not found</p><Button variant="outline" className="h-11" asChild><Link to="/requirements">Your requirements</Link></Button></>}</div></AppLayout>;

  const zone = activeChapter!.timezone;
  const order = { missed: 0, open: 1, met: 2, exempt: 3 };
  const rows = standings.map((s) => ({ s, name: personById(people, s.user_id)?.full_name ?? "Member" })).sort((a, b) => order[a.s.status] - order[b.s.status] || a.name.localeCompare(b.name));
  const chosen = rows.find((x) => x.s.user_id === open);
  const date = (iso: string) => formatIn(iso, zone, { month: "short", day: "numeric", year: "numeric" });
  const change = async (action: PromiseLike<{ error: unknown }>, done: string, leave = false) => {
    const { error } = await action;
    if (error) return void toast.error("Could not save");
    toast.success(done);
    if (leave) navigate("/requirements", { replace: true });
    await Promise.all([["requirements"], ["requirement-standings"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <Button variant="ghost" className="-ml-3 h-11" asChild><Link to="/requirements"><ArrowLeft className="mr-2 h-5 w-5" />Requirements</Link></Button>
          <RequirementDialog requirement={r}><Button variant="outline" className="h-11"><Pencil className="mr-2 h-4 w-4" />Edit</Button></RequirementDialog>
        </div>
        <div className="space-y-1"><h1 className="break-words text-2xl font-bold">{r.title}</h1><p className="text-muted-foreground">{[REQUIREMENT_KINDS[r.kind as keyof typeof REQUIREMENT_KINDS], `${date(r.starts_at)} – ${date(r.due_at)}`, r.term, r.archived_at ? "Archived" : null].filter(Boolean).join(" · ")}</p>{r.description && <p className="whitespace-pre-line break-words pt-2">{r.description}</p>}</div>
        <dl className="grid grid-cols-4 divide-x divide-border rounded-lg border border-border">
          {(["met", "open", "missed", "exempt"] as const).map((k) => <div key={k} className="p-3"><dt className="text-sm text-muted-foreground">{{ met: "Done", open: "Open", missed: "Missed", exempt: "Exempt" }[k]}</dt><dd className="text-2xl font-bold tabular-nums">{standings.filter((s) => s.status === k).length}</dd></div>)}
        </dl>
        <section>
          <div className="flex min-h-11 items-center justify-between"><h2 className="text-base font-semibold">Members</h2>
            <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Export to a spreadsheet" onClick={() => downloadCsv(`${r.title}.csv`, [["Name", "Progress", "Status", "Due"], ...rows.map(({ s, name }) => [name, amountLabel(r, s.value === null ? null : Number(s.value)), statusLabel(r, s), date(s.due_at)])])}><Download className="h-5 w-5" /></Button></div>
          {rows.length === 0 && <p className="py-4 text-muted-foreground">Nobody yet</p>}
          <ul className="divide-y divide-border">
            {rows.map(({ s, name }) => (
              <li key={s.user_id}><button type="button" onClick={() => setOpen(s.user_id)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left transition-colors hover:bg-muted/50">
                <span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="block text-sm text-muted-foreground">{amountLabel(r, s.value === null ? null : Number(s.value))}{s.due_at !== r.due_at && ` · Due ${date(s.due_at)}`}</span></span>
                <span className={cn("shrink-0 text-sm font-medium", s.status === "missed" ? "text-destructive" : s.status === "open" ? "text-muted-foreground" : "text-gold")}>{statusLabel(r, s)}</span></button></li>
            ))}
          </ul>
        </section>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" className="h-11" onClick={() => change(supabase.from("requirements").update({ archived_at: r.archived_at ? null : new Date().toISOString() }).eq("id", r.id), r.archived_at ? "Restored" : "Archived")}>{r.archived_at ? "Restore" : "Archive"}</Button>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline" className="h-11 text-destructive">Delete</Button></AlertDialogTrigger>
            <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this requirement?</AlertDialogTitle><AlertDialogDescription>Its credits and exceptions are deleted too. This cannot be undone. Archive it instead to keep a record.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => change(supabase.from("requirements").delete().eq("id", r.id), "Deleted", true)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {chosen && <PersonRecords key={chosen.s.user_id} r={r} s={chosen.s} name={chosen.name} onClose={() => setOpen(null)} />}
    </AppLayout>
  );
};

export default RequirementDetail;
