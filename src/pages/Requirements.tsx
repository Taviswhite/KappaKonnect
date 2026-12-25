import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { RequirementDialog } from "@/components/requirements/RequirementDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCan } from "@/lib/permissions";
import { amountLabel, statusLabel, useRequirements, useStandings, type Requirement, type Standing } from "@/lib/requirements";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

const Bar = ({ value, max, label, bad }: { value: number; max: number; label: string; bad?: boolean }) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} className="h-1.5 overflow-hidden rounded-full bg-muted">
    <div className={cn("h-full rounded-full", bad ? "bg-destructive" : "bg-accent")} style={{ width: `${Math.min(100, max ? (100 * value) / max : 0)}%` }} />
  </div>
);

function Mine({ r, s }: { r: Requirement; s: Standing }) {
  const { activeChapter } = useAuth();
  return (
    <div className="space-y-2 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 break-words font-body text-base font-semibold">{r.title}</h2>
        <span className={cn("shrink-0 text-sm font-medium", s.status === "missed" ? "text-destructive" : s.status === "open" ? "text-muted-foreground" : "text-gold")}>{statusLabel(r, s)}</span>
      </div>
      {s.status !== "exempt" && <Bar value={Number(s.value ?? 0)} max={r.target} label={r.title} bad={s.status === "missed"} />}
      <p className="flex justify-between gap-3 text-sm text-muted-foreground"><span>{amountLabel(r, s.value === null ? null : Number(s.value))}</span><span>Due {formatIn(s.due_at, activeChapter!.timezone, { month: "short", day: "numeric" })}</span></p>
      {r.description && <p className="whitespace-pre-line break-words text-sm">{r.description}</p>}
      {r.kind === "document" && s.status === "open" && <Button variant="outline" className="h-11" asChild><Link to="/documents">Sign it</Link></Button>}
    </div>
  );
}

const Requirements = () => {
  const { user, activeChapter } = useAuth();
  const canManage = useCan("manage_requirements");
  const [everyone, setEveryone] = useState(false);
  const [term, setTerm] = useState("");
  const { data: all, isLoading, isError, refetch } = useRequirements();
  const { data: standings, isLoading: counting, isError: failed, refetch: recount } = useStandings();
  const terms = [...new Set((all ?? []).map((r) => r.term).filter((t): t is string => !!t))];
  const current = (all ?? []).filter((r) => !term || r.term === term);
  const own = current.flatMap((r) => standings?.filter((s) => s.requirement_id === r.id && s.user_id === user?.id).map((s) => ({ id: r.id, r, s })) ?? []);
  const states = { isLoading: isLoading || counting, isError: isError || failed, onRetry: () => { void refetch(); void recount(); } };

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Requirements</h1>
          {canManage && <RequirementDialog><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />New</Button></RequirementDialog>}
        </div>
        {(canManage || terms.length > 0) && (
          <div className="flex items-end justify-between gap-3 border-b border-border">
            {canManage ? <nav aria-label="Requirements shown" className="flex gap-6">
              {[false, true].map((v) => <button key={String(v)} type="button" aria-pressed={everyone === v} onClick={() => setEveryone(v)}
                className={cn("min-h-11 border-b-2 text-sm font-medium transition-colors", everyone === v ? "border-crimson text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{v ? "Everyone" : "Mine"}</button>)}
            </nav> : <span />}
            {terms.length > 0 && <select aria-label="Semester" value={term} onChange={(e) => setTerm(e.target.value)} className="mb-1 h-10 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="">All semesters</option>{terms.map((t) => <option key={t}>{t}</option>)}</select>}
          </div>
        )}
        {everyone && canManage ? (
          <HomeList items={all && current} {...states} empty="No requirements">
            {(r) => {
              const people = standings?.filter((s) => s.requirement_id === r.id && s.status !== "exempt") ?? [];
              const met = people.filter((s) => s.status === "met").length;
              const missed = people.filter((s) => s.status === "missed").length;
              return (
                <Link to={`/requirements/${r.id}`} className="flex min-h-16 items-center gap-3 py-3 transition-colors hover:bg-muted/50">
                  <span className="min-w-0 flex-1 space-y-1.5">
                    <span className="block truncate font-semibold">{r.title}</span>
                    {r.archived_at ? null : <Bar value={met} max={people.length} label={`Members done with ${r.title}`} />}
                    <span className="block text-sm text-muted-foreground">{r.archived_at ? "Archived" : [`${met} of ${people.length} done`, missed ? `${missed} missed` : null].filter(Boolean).join(" · ")} · Due {formatIn(r.due_at, activeChapter!.timezone, { month: "short", day: "numeric", year: "numeric" })}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              );
            }}
          </HomeList>
        ) : <HomeList items={all && standings && own} {...states} empty="No requirements">{({ r, s }) => <Mine r={r} s={s} />}</HomeList>}
      </div>
    </AppLayout>
  );
};

export default Requirements;
