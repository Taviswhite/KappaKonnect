import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { HomeList } from "@/components/dashboard/HomeSection";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { downloadCsv } from "@/lib/csv";
import type { ChapterEvent } from "@/lib/events";
import { formatIn } from "@/lib/time";

const STATUS: Record<string, string> = { present: "Present", excused: "Excused", absent: "Absent" };

function Stats({ items }: { items: [string, number][] }) {
  return (
    <dl className="grid auto-cols-fr grid-flow-col divide-x divide-border rounded-lg border border-border">
      {items.map(([name, value]) => (
        <div key={name} className="p-3">
          <dt className="text-sm text-muted-foreground">{name}</dt>
          <dd className="text-xl font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type RosterRow = { user_id: string; full_name: string; expected: boolean; status: string; method: string | null; checked_in_at: string | null; reason: string | null };

export function Roster({ event, zone }: { event: ChapterEvent; zone: string }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<RosterRow | null>(null);
  const [status, setStatus] = useState("present");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["event-roster", event.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("event_roster", { _event_id: event.id });
      if (error) throw error;
      return data as RosterRow[];
    },
    refetchInterval: 30_000,
  });
  const rows = data ?? [];
  const time = (iso: string) => formatIn(iso, zone, { hour: "numeric", minute: "2-digit" });
  const shown = rows.filter((r) => r.full_name.toLowerCase().includes(search.trim().toLowerCase())).map((r) => ({ ...r, id: r.user_id }));

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.rpc("set_attendance", { _event_id: event.id, _user_id: editing!.user_id, _status: status, _reason: reason.trim() });
    setSaving(false);
    if (error) return void toast.error("Could not save the correction");
    setEditing(null);
    await queryClient.invalidateQueries();
    toast.success("Attendance corrected");
  };

  return (
    <div className="space-y-4">
      <Stats items={[["Present", rows.filter((r) => r.status === "present").length], ["Expected", rows.filter((r) => r.expected).length], ["Excused", rows.filter((r) => r.status === "excused").length]]} />
      <div className="flex gap-2">
        <Input type="search" aria-label="Search members" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button variant="outline" size="icon" className="h-11 w-11 shrink-0" aria-label="Export attendance" disabled={!rows.length} onClick={() =>
          downloadCsv("attendance.csv", [["Name", "Expected", "Status", "Checked in", "Method", "Reason"],
            ...rows.map((r) => [r.full_name, r.expected ? "Yes" : "No", STATUS[r.status], r.checked_in_at ? formatIn(r.checked_in_at, zone, { dateStyle: "short", timeStyle: "short" }) : "", r.method, r.reason])])}>
          <Download className="h-4 w-4" />
        </Button>
      </div>
      <HomeList items={shown} isLoading={isLoading} isError={isError} onRetry={refetch} empty={search ? "No one by that name" : "No members"}>
        {(r) => (
          <button type="button" className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-left transition-colors hover:bg-muted/50"
            onClick={() => { setEditing(r); setStatus(r.status === "absent" ? "present" : r.status); setReason(""); }}>
            <span className="min-w-0">
              <span className="block truncate font-medium">{r.full_name}</span>
              {r.reason && <span className="block truncate text-sm text-muted-foreground">{r.reason}</span>}
            </span>
            <span className={`shrink-0 text-right text-sm ${r.status === "present" ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
              {STATUS[r.status]}{r.status === "present" && r.method !== "manual" && r.checked_in_at && <span className="block font-normal text-muted-foreground">{time(r.checked_in_at)}</span>}
            </span>
          </button>
        )}
      </HomeList>
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing?.full_name}</DialogTitle>
            <DialogDescription>Corrections are recorded with your name and reason.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <fieldset className="grid grid-cols-3 gap-2">
              <legend className="sr-only">Status</legend>
              {Object.entries(STATUS).map(([value, label]) => (
                <label key={value} className="flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-input text-sm font-medium has-[:checked]:border-crimson has-[:checked]:bg-crimson has-[:checked]:text-crimson-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                  <input type="radio" name="status" className="sr-only" checked={status === value} onChange={() => setStatus(value)} />{label}
                </label>
              ))}
            </fieldset>
            <div className="space-y-1.5">
              <Label htmlFor="correction-reason">Reason</Label>
              <Input id="correction-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
            </div>
            <div className="sheet-footer"><Button type="submit" className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90" disabled={saving || reason.trim().length < 3}>{saving ? "Saving…" : "Save"}</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type Guest = Tables<"event_guests">;
const EMPTY = { name: "", email: "", organization: "", here: true };

export function Guests({ event, zone }: { event: ChapterEvent; zone: string }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<(typeof EMPTY & { id?: string }) | null>(null);
  const [removing, setRemoving] = useState<Guest | null>(null);
  const [saving, setSaving] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["event-guests", event.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("event_guests").select("*").eq("event_id", event.id).order("name");
      if (error) throw error;
      return data;
    },
    refetchInterval: 30_000,
  });
  const guests = data ?? [];
  const reload = () => queryClient.invalidateQueries({ queryKey: ["event-guests", event.id] });

  const save = async () => {
    const f = form!;
    setSaving(true);
    const email = f.email.trim().toLowerCase();
    const { error } = f.id
      ? await supabase.from("event_guests").update({ name: f.name.trim(), email: email || null, organization: f.organization.trim() || null }).eq("id", f.id)
      : await supabase.rpc("add_event_guest", { _event_id: event.id, _name: f.name.trim(), _email: email || undefined, _organization: f.organization.trim() || undefined, _checked_in: f.here });
    setSaving(false);
    if (error) return void toast.error(error.code === "23505" ? "Another guest already uses that email" : error.code === "23514" ? "Check the name and email" : "Could not save the guest");
    setForm(null);
    await reload();
  };
  const remove = async () => {
    const { error } = await supabase.from("event_guests").delete().eq("id", removing!.id);
    setRemoving(null);
    if (error) return void toast.error("Could not remove the guest");
    await reload();
  };
  const valid = !!form && form.name.trim().length >= 2 && (form.here || !!form.id || !!form.email.trim());

  return (
    <div className="space-y-4">
      <Stats items={[["Checked in", guests.filter((g) => g.checked_in_at).length], ["Invited", guests.filter((g) => g.invited).length]]} />
      <div className="flex gap-2">
        <Button variant="outline" className="h-11 flex-1" onClick={() => setForm({ ...EMPTY, here: event.guest_access !== "invited" })}><UserPlus className="mr-2 h-4 w-4" />Add guest</Button>
        <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Export guests" disabled={!guests.length} onClick={() =>
          downloadCsv("guests.csv", [["Name", "Email", "Organization", "Invited", "Checked in"],
            ...guests.map((g) => [g.name, g.email, g.organization, g.invited ? "Yes" : "No", g.checked_in_at ? formatIn(g.checked_in_at, zone, { dateStyle: "short", timeStyle: "short" }) : ""])])}>
          <Download className="h-4 w-4" />
        </Button>
      </div>
      <HomeList items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No guests">
        {(g) => (
          <div className="flex min-h-14 items-center gap-2">
            <button type="button" className="min-w-0 flex-1 py-2 text-left" onClick={() => setForm({ id: g.id, name: g.name, email: g.email ?? "", organization: g.organization ?? "", here: true })}>
              <span className="block truncate font-medium">{g.name}</span>
              <span className="block truncate text-sm text-muted-foreground">{[g.organization, g.email].filter(Boolean).join(" · ")}</span>
            </button>
            <span className="shrink-0 text-sm text-muted-foreground">{g.checked_in_at ? formatIn(g.checked_in_at, zone, { hour: "numeric", minute: "2-digit" }) : "Invited"}</span>
            <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Remove ${g.name}`} onClick={() => setRemoving(g)}><Trash2 className="h-4 w-4" /></Button>
          </div>
        )}
      </HomeList>
      <Dialog open={!!form} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{form?.id ? "Edit guest" : "Add guest"}</DialogTitle><DialogDescription className="sr-only">Guest details</DialogDescription></DialogHeader>
          {form && (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) void save(); }}>
              {([["name", "Name", "text", 120], ["email", form.here ? "Email (optional)" : "Email", "email", 254], ["organization", "Organization (optional)", "text", 160]] as const).map(([key, label, type, max]) => (
                <div key={key} className="space-y-1.5">
                  <Label htmlFor={`guest-${key}`}>{label}</Label>
                  <Input id={`guest-${key}`} type={type} maxLength={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
              {!form.id && (
                <div className="flex min-h-11 items-center justify-between">
                  <Label htmlFor="guest-here">Check in now</Label>
                  <Switch id="guest-here" checked={form.here} onCheckedChange={(here) => setForm({ ...form, here })} />
                </div>
              )}
              <div className="sheet-footer"><Button type="submit" className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90" disabled={!valid || saving}>{saving ? "Saving…" : "Save"}</Button></div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Their details and check-in are deleted. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Remove</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
