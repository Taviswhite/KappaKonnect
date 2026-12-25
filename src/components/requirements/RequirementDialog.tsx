import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useCommittees } from "@/lib/committees";
import { useDirectory } from "@/lib/directory";
import { EVENT_KINDS, REQUIREMENT_KINDS, type Requirement } from "@/lib/requirements";
import { toZonedInput, zonedInputToIso } from "@/lib/time";

const selectClass = "h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";
interface Values { title: string; description: string; kind: keyof typeof REQUIREMENT_KINDS; target: string; unit: string; event_kind: string; document_id: string; term: string; starts: string; due: string; audience: string; committee_id: string; people: string[] }

function RequirementForm({ requirement: r, onDone }: { requirement?: Requirement; onDone: () => void }) {
  const { activeChapter } = useAuth();
  const zone = activeChapter!.timezone;
  const queryClient = useQueryClient();
  const { data: committees = [] } = useCommittees();
  const { data: people = [] } = useDirectory();
  const { data: documents = [] } = useQuery({
    queryKey: ["signable-documents"],
    queryFn: async () => {
      const { data, error } = await supabase.from("documents").select("id, name").eq("chapter_id", activeChapterId()).eq("requires_signature", true).order("name");
      if (error) throw error;
      return data;
    },
  });
  const { data: chosen } = useQuery({
    queryKey: ["requirement-people", r?.id],
    enabled: r?.audience === "selected",
    queryFn: async () => {
      const { data, error } = await supabase.from("requirement_people").select("user_id").eq("requirement_id", r!.id);
      if (error) throw error;
      return data.map((p) => p.user_id);
    },
  });
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<Values>({
    defaultValues: {
      title: r?.title ?? "", description: r?.description ?? "", kind: (r?.kind as Values["kind"]) ?? "events", target: r ? String(r.target) : "", unit: r?.unit ?? "", event_kind: r?.event_kind ?? "", document_id: r?.document_id ?? "", term: r?.term ?? "",
      starts: toZonedInput(r?.starts_at ?? new Date(), zone).slice(0, 10), due: r ? toZonedInput(r.due_at, zone).slice(0, 10) : "", audience: r?.audience ?? "all", committee_id: r?.committee_id ?? "", people: [],
    },
  });
  const [kind, audience] = [watch("kind"), watch("audience")];
  const picked = watch("people").length ? watch("people") : (chosen ?? []);

  const save = handleSubmit(async (v) => {
    const fields = {
      title: v.title.trim(), description: v.description.trim() || null, kind: v.kind, target: v.kind === "document" ? 1 : Number(v.target), unit: v.kind === "manual" ? v.unit.trim() || null : null, event_kind: v.event_kind || null,
      document_id: v.document_id || null, term: v.term.trim() || null, starts_at: zonedInputToIso(`${v.starts}T00:00`, zone), due_at: zonedInputToIso(`${v.due}T23:59`, zone), audience: v.audience, committee_id: v.committee_id || null,
    };
    // A new requirement has no id; the generated type does not say it may be null.
    const { error } = await supabase.rpc("save_requirement", { _chapter_id: activeChapterId(), _id: (r?.id ?? null) as string, _fields: fields, _people: v.audience === "selected" ? picked : [] });
    if (error) return void toast.error(error.code === "22023" ? error.message : "Could not save the requirement");
    await Promise.all([["requirements"], ["requirement-standings"], ["requirement-people"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    toast.success(r ? "Requirement saved" : "Requirement added");
    onDone();
  });
  const problem = (name: keyof Values) => errors[name] && <p id={`req-${name}-error`} role="alert" className="text-sm text-destructive">{errors[name]?.message as string}</p>;
  const aria = (name: keyof Values) => ({ id: `req-${name}`, "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `req-${name}-error` : undefined });

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="req-title">Name</Label><Input {...aria("title")} className="h-11" maxLength={200} {...register("title", { validate: (x) => !!x.trim() || "Enter a name" })} />{problem("title")}</div>
      <div className="space-y-1.5"><Label htmlFor="req-kind">How it is measured</Label><select {...aria("kind")} className={selectClass} {...register("kind")}>{Object.entries(REQUIREMENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      {kind === "document" ? (
        <div className="space-y-1.5"><Label htmlFor="req-document_id">Document</Label>
          <select {...aria("document_id")} className={selectClass} {...register("document_id", { validate: (x, all) => all.kind !== "document" || !!x || "Choose a document that asks for signatures" })}><option value="">Choose a document</option>{documents.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>{problem("document_id")}</div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5"><Label htmlFor="req-target">{kind === "attendance" ? "Goal (%)" : "Goal"}</Label>
            <Input {...aria("target")} type="number" inputMode="decimal" min={1} max={kind === "attendance" ? 100 : 10000} className="h-11" {...register("target", { validate: (x, all) => all.kind === "document" || (Number(x) > 0 && Number(x) <= (all.kind === "attendance" ? 100 : 10000)) || "Enter a number above 0" })} />{problem("target")}</div>
          {kind === "events" && <div className="space-y-1.5"><Label htmlFor="req-event_kind">Which events</Label><select {...aria("event_kind")} className={selectClass} {...register("event_kind")}><option value="">Any event</option>{Object.entries(EVENT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}
          {kind === "manual" && <div className="space-y-1.5"><Label htmlFor="req-unit">Unit</Label><Input {...aria("unit")} className="h-11" maxLength={30} placeholder="hours" {...register("unit")} /></div>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5"><Label htmlFor="req-starts">Counts from</Label><Input {...aria("starts")} type="date" className="h-11" {...register("starts", { required: "Choose a date" })} />{problem("starts")}</div>
        <div className="space-y-1.5"><Label htmlFor="req-due">Due</Label><Input {...aria("due")} type="date" className="h-11" {...register("due", { validate: (x, all) => (!x ? "Choose a date" : x >= all.starts || "Must be after the start") })} />{problem("due")}</div>
      </div>
      <div className="space-y-1.5"><Label htmlFor="req-term">Semester</Label><Input {...aria("term")} className="h-11" maxLength={40} placeholder="Spring 2027" {...register("term")} /></div>
      <div className="space-y-1.5"><Label htmlFor="req-audience">Who it is for</Label><select {...aria("audience")} className={selectClass} {...register("audience")}><option value="all">All members</option>{committees.length > 0 && <option value="committee">A committee</option>}<option value="selected">Certain members</option></select></div>
      {audience === "committee" && <div className="space-y-1.5"><Label htmlFor="req-committee_id">Committee</Label><select {...aria("committee_id")} className={selectClass} {...register("committee_id", { validate: (x, all) => all.audience !== "committee" || !!x || "Choose a committee" })}><option value="">Choose a committee</option>{committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>{problem("committee_id")}</div>}
      {audience === "selected" && (
        <fieldset className="max-h-56 overflow-y-auto rounded-md border border-border px-3"><legend className="sr-only">Members</legend>
          {people.filter((p) => p.key.startsWith("m:") && p.role !== "alumni").map((p) => (
            <label key={p.key} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[hsl(var(--crimson))]" checked={picked.includes(p.user_id!)}
              onChange={(e) => setValue("people", e.target.checked ? [...picked, p.user_id!] : picked.filter((x) => x !== p.user_id))} />{p.full_name}</label>
          ))}
        </fieldset>
      )}
      <div className="space-y-1.5"><Label htmlFor="req-description">Details</Label><Textarea {...aria("description")} rows={3} maxLength={2000} {...register("description")} /></div>
      <Button type="submit" disabled={isSubmitting} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">{isSubmitting ? "Saving…" : r ? "Save" : "Add requirement"}</Button>
    </form>
  );
}

export function RequirementDialog({ children, requirement }: { children: ReactNode; requirement?: Requirement }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{requirement ? "Edit requirement" : "New requirement"}</DialogTitle><DialogDescription className="sr-only">Requirement details</DialogDescription></DialogHeader>
        <RequirementForm requirement={requirement} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
