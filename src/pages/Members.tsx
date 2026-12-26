import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronRight, Plus, Search, Star } from "lucide-react";
import { AboutChapter } from "@/components/chapters/AboutChapter";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { CreateAlumniDialog } from "@/components/dialogs/CreateAlumniDialog";
import { Leadership } from "@/components/members/Leadership";
import { PersonProfile } from "@/components/members/PersonProfile";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { MEMBER_VIEWS, groupPeople, leadersOf, positionLabel, useDirectory, useLeadAdvisor, workOf, type MemberView, type Person } from "@/lib/directory";
import { useTitles } from "@/lib/titles";
import { formatCrossingDisplay } from "@/lib/utils";

const EMPTY: Record<MemberView, string> = {
  all: "No members", active: "No current members", eboard: "No E-Board members", officers: "No officers", advisors: "No chapter advisors", mentors: "Nobody has offered to mentor yet", alumni: "No alumni",
};

function PersonRow({ person, onOpen }: { person: Person; onOpen: () => void }) {
  const detail = [formatCrossingDisplay(person), person.role === "alumni" ? workOf(person) : person.committees.filter((c) => !person.chairs.includes(c)).join(", ")].filter(Boolean).join(" · ");
  const position = positionLabel(person) ?? (person.role === "alumni" ? "Alumni" : null);
  return (
    <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-3 py-2 text-left transition-colors hover:bg-muted/50">
      <AlumniAvatar alum={person} className="h-12 w-12 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{person.full_name}</span>
          {person.is_featured && <Star className="h-3.5 w-3.5 shrink-0 fill-current text-brand" aria-label="Featured" />}
        </span>
        {position && <span className="block truncate text-sm text-brand">{position}</span>}
        {detail && <span className="block truncate text-sm text-muted-foreground">{detail}</span>}
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}

const Members = () => {
  const { hasRole } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") ?? "") in MEMBER_VIEWS ? (params.get("view") as MemberView) : "all";
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [committee, setCommittee] = useState("");
  const [open, setOpen] = useState<Person | null>(null);
  const { data: people, isLoading, isError, refetch } = useDirectory();
  const { data: lead } = useLeadAdvisor();
  const titles = (useTitles().data ?? []).map((t) => t.name);
  const committees = [...new Set((people ?? []).flatMap((p) => p.committees))].sort();
  // The pictures head the whole chapter; a search or filter is a plain list.
  const leaders = people && view === "all" && !committee && !search.trim() ? leadersOf(people, lead, titles) : null;
  const groups = groupPeople(leaders?.rest ?? people ?? [], view, search, view === "alumni" ? "" : committee, titles).filter((g) => g.people.length > 0);

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <AboutChapter />
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Search members" placeholder="Search members" className="h-11 min-h-11 pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <FilterMenu className="max-w-[50%]" sections={[
            { label: "Show", value: view, onChange: (v) => { setSearch(""); setParams(v === "all" ? {} : { view: v }, { replace: true }); }, options: Object.entries(MEMBER_VIEWS) },
            ...(committees.length > 0 && view !== "alumni"
              ? [{ label: "Committee", value: committee, onChange: setCommittee, options: [["", "All committees"], ...committees.map((c) => [c, c])] as [string, string][] }] : []),
          ]} />
          {view === "alumni" && (hasRole("admin") || hasRole("e_board")) && <CreateAlumniDialog><Button size="icon" className="shrink-0" aria-label="Add alumni"><Plus className="!size-5" /></Button></CreateAlumniDialog>}
        </div>
        {isLoading ? <div className="h-64 animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" />
          : isError ? <div role="alert" className="flex items-center justify-between py-4"><p className="font-medium">Could not load members</p><Button variant="outline" className="h-11" onClick={() => refetch()}>Retry</Button></div>
          : !groups.length && !leaders ? <p className="py-8 text-muted-foreground">{search.trim() || committee ? "No matches" : EMPTY[view]}</p>
          : <>
            {leaders && <Leadership leaders={leaders} onOpen={setOpen} />}
            {groups.map((g) => (
            <section key={g.heading ?? "all"}>
              {g.heading && <h2 className="py-2 text-base font-semibold">{g.heading}</h2>}
              <ul className="divide-y divide-border">
                {g.people.map((p) => <li key={p.key}><PersonRow person={p} onOpen={() => setOpen(p)} /></li>)}
              </ul>
            </section>
            ))}
          </>}
      </div>
      {open && <PersonProfile key={open.key} person={people?.find((p) => p.key === open.key) ?? open} onClose={() => setOpen(null)} />}
    </AppLayout>
  );
};

export default Members;
