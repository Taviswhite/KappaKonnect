import { useState } from "react";
import { Check } from "lucide-react";
import { Link } from "react-router-dom";
import { RequirementBar } from "@/components/requirements/RequirementBar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { amountLabel, myProgress, shortAmount, statusLabel, useRequirements, useStandings } from "@/lib/requirements";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const FEW = 3;

/** How far along this person is with the chapter's objectives. One short line each; a tap shows the rest. */
export function MyObjectives() {
  const { user, activeChapter } = useAuth();
  const objectives = useRequirements();
  const standings = useStandings();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (objectives.isError || standings.isError) {
    return (
      <div className="flex items-center justify-between gap-3 py-2" role="alert">
        <p className="font-medium">Could not load objectives</p>
        <Button variant="outline" className="h-11" onClick={() => { void objectives.refetch(); void standings.refetch(); }}>Retry</Button>
      </div>
    );
  }
  if (!objectives.data || !standings.data) return <div className="h-16 animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" />;
  const { done, total, own, left } = myProgress(objectives.data, standings.data, user!.id);
  if (!total) return null;
  const shown = all ? own : left.slice(0, FEW);
  const chosen = own.find(({ r }) => r.id === open);
  const value = (v: number | null) => (v === null ? null : Number(v));

  return (
    <section aria-labelledby="objectives" className="rounded-lg border border-border px-3 py-1">
      <div className="flex min-h-9 items-center justify-between gap-3 text-sm">
        <h2 id="objectives" className="font-body text-sm font-semibold">Objectives <span className="ml-1 font-medium text-gold">{done} of {total}</span></h2>
        {total > left.slice(0, FEW).length && <button type="button" aria-expanded={all} onClick={() => setAll((a) => !a)} className="-mr-2 min-h-9 px-2 text-muted-foreground hover:text-foreground">{all ? "Show less" : "Show all"}</button>}
      </div>
      {shown.map(({ r, s }) => (
        <button key={r.id} type="button" onClick={() => setOpen(r.id)} className="flex min-h-9 w-full items-center gap-3 text-left text-sm transition-colors hover:bg-muted/50">
          <span className="min-w-0 flex-1 truncate">{r.title}</span>
          {s.status === "met" ? <Check className="h-4 w-4 text-gold" aria-label="Done" /> : (
            <>
              <span className={cn("shrink-0 text-xs tabular-nums text-muted-foreground", s.status === "missed" && "font-medium text-destructive")}>{s.status === "missed" ? "Missed" : shortAmount(r, value(s.value))}</span>
              <span className="w-14 shrink-0"><RequirementBar value={Number(s.value ?? 0)} max={r.target} label={r.title} bad={s.status === "missed"} /></span>
            </>
          )}
        </button>
      ))}
      {chosen && (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
            <DialogHeader className="text-left">
              <DialogTitle className="break-words">{chosen.r.title}</DialogTitle>
              <DialogDescription>{statusLabel(chosen.r, chosen.s)} · Due {formatIn(chosen.s.due_at, activeChapter!.timezone, { month: "short", day: "numeric", year: "numeric" })}</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <RequirementBar value={Number(chosen.s.value ?? 0)} max={chosen.r.target} label={chosen.r.title} bad={chosen.s.status === "missed"} />
              <p className="text-sm text-muted-foreground">{amountLabel(chosen.r, value(chosen.s.value))}</p>
            </div>
            {chosen.r.description && <p className="whitespace-pre-line break-words">{chosen.r.description}</p>}
            {chosen.r.kind === "document" && chosen.s.status === "open" && <Button variant="outline" className="h-11" asChild><Link to="/documents">Sign it</Link></Button>}
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
