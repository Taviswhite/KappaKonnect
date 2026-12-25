import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AdminTitle } from "@/components/layout/AdminTitle";
import { AppLayout } from "@/components/layout/AppLayout";
import { RequirementBar } from "@/components/requirements/RequirementBar";
import { RequirementDialog } from "@/components/requirements/RequirementDialog";
import { Button } from "@/components/ui/button";
import { FilterMenu } from "@/components/ui/filter-menu";
import { useAuth } from "@/contexts/AuthContext";
import { useRequirements, useStandings } from "@/lib/requirements";
import { formatIn } from "@/lib/time";

const AdminObjectives = () => {
  const { activeChapter } = useAuth();
  const [term, setTerm] = useState("");
  const { data: all, isLoading, isError, refetch } = useRequirements();
  const { data: standings, isLoading: counting, isError: failed, refetch: recount } = useStandings();
  const terms = [...new Set((all ?? []).map((r) => r.term).filter((t): t is string => !!t))];
  const current = (all ?? []).filter((r) => !term || r.term === term);
  const states = { isLoading: isLoading || counting, isError: isError || failed, onRetry: () => { void refetch(); void recount(); } };

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <AdminTitle>Objectives</AdminTitle>
          <RequirementDialog><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />New</Button></RequirementDialog>
        </div>
        {terms.length > 0 && <FilterMenu sections={[{ label: "Semester", value: term, onChange: setTerm, options: [["", "All semesters"], ...terms.map((t): [string, string] => [t, t])] }]} />}
          <HomeList boxed items={all && current} {...states} empty="No objectives">
            {(r) => {
              const people = standings?.filter((s) => s.requirement_id === r.id && s.status !== "exempt") ?? [];
              const met = people.filter((s) => s.status === "met").length;
              const missed = people.filter((s) => s.status === "missed").length;
              return (
                <Link to={`/admin/objectives/${r.id}`} className="flex min-h-16 items-center gap-3 py-3 transition-colors hover:bg-muted/50">
                  <span className="min-w-0 flex-1 space-y-1.5">
                    <span className="block truncate font-semibold">{r.title}</span>
                    {r.archived_at ? null : <RequirementBar value={met} max={people.length} label={`Members done with ${r.title}`} />}
                    <span className="block text-sm text-muted-foreground">{r.archived_at ? "Archived" : [`${met} of ${people.length} done`, missed ? `${missed} missed` : null].filter(Boolean).join(" · ")} · Due {formatIn(r.due_at, activeChapter!.timezone, { month: "short", day: "numeric", year: "numeric" })}</span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              );
            }}
          </HomeList>
      </div>
    </AppLayout>
  );
};

export default AdminObjectives;
