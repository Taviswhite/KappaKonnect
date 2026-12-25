import { ArrowRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { RequirementBar } from "@/components/requirements/RequirementBar";
import { RequirementDialog } from "@/components/requirements/RequirementDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCan } from "@/lib/permissions";
import { amountLabel, myProgress, useRequirements, useStandings } from "@/lib/requirements";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

/** How far along this person is with what the chapter requires of them. */
export function MyRequirements() {
  const { user, activeChapter } = useAuth();
  const canManage = useCan("manage_requirements");
  const requirements = useRequirements();
  const standings = useStandings();
  if (requirements.isError || standings.isError) {
    return (
      <div className="flex items-center justify-between gap-3 py-2" role="alert">
        <p className="font-medium">Could not load requirements</p>
        <Button variant="outline" className="h-11" onClick={() => { void requirements.refetch(); void standings.refetch(); }}>Retry</Button>
      </div>
    );
  }
  if (!requirements.data || !standings.data) return <div className="h-20 animate-pulse rounded-xl bg-muted/50" role="status" aria-label="Loading" />;
  const { done, total, left } = myProgress(requirements.data, standings.data, user!.id);
  if (!total) {
    return canManage && !requirements.data.length ? (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card py-1 pl-4 pr-1">
        <p className="text-muted-foreground">No requirements</p>
        <RequirementDialog><Button variant="ghost" className="h-11 px-3"><Plus className="mr-1 h-4 w-4" />New</Button></RequirementDialog>
      </div>
    ) : null;
  }
  return (
    <Link to="/requirements" className="block rounded-xl border border-border bg-card p-4 transition-colors duration-200 hover:border-gold/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="mb-2 flex items-center justify-between gap-3">
        <span className="font-semibold">Requirements</span>
        <span className="flex items-center gap-2 text-sm font-medium text-gold">{done} of {total} done<ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" /></span>
      </span>
      <RequirementBar value={done} max={total} label="Requirements done" />
      {left.length > 0 && (
        <span className="mt-4 block space-y-3">
          {left.slice(0, 4).map(({ r, s }) => (
            <span key={r.id} className="block space-y-1.5">
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{r.title}</span>
                <span className={cn("shrink-0", s.status === "missed" ? "font-medium text-destructive" : "text-muted-foreground")}>{s.status === "missed" ? "Missed" : `Due ${formatIn(s.due_at, activeChapter!.timezone, { month: "short", day: "numeric" })}`}</span>
              </span>
              <RequirementBar value={Number(s.value ?? 0)} max={r.target} label={r.title} bad={s.status === "missed"} />
              <span className="block text-sm text-muted-foreground">{amountLabel(r, s.value === null ? null : Number(s.value))}</span>
            </span>
          ))}
          {left.length > 4 && <span className="block text-sm text-muted-foreground">{left.length - 4} more</span>}
        </span>
      )}
    </Link>
  );
}
