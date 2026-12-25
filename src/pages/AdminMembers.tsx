import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AdminTitle } from "@/components/layout/AdminTitle";
import { AppLayout } from "@/components/layout/AppLayout";
import { ManagePerson } from "@/components/members/ManagePerson";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { MEMBER_VIEWS, ROLES, groupPeople, useDirectory, type MemberView } from "@/lib/directory";

/** Where roles, permissions, titles and advisors are set. The directory itself only shows people. */
const AdminMembers = () => {
  const { data: people, isLoading, isError, refetch } = useDirectory();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<MemberView>("active");
  const [open, setOpen] = useState<string | null>(null);
  const shown = people && groupPeople(people, view, search).flatMap((g) => g.people).map((p) => ({ id: p.key, p }));
  const chosen = people?.find((p) => p.key === open);
  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-4">
        <AdminTitle>Members and roles</AdminTitle>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Search members" placeholder="Search members" className="h-11 min-h-11 pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <FilterMenu className="max-w-[50%]" sections={[{ label: "Show", value: view, onChange: (v) => { setSearch(""); setView(v as MemberView); }, options: [["active", MEMBER_VIEWS.active], ...Object.entries(MEMBER_VIEWS).filter(([k]) => k !== "active")] }]} />
        </div>
        <HomeList boxed items={shown} isLoading={isLoading} isError={isError} onRetry={refetch} empty={search.trim() ? "No matches" : "Nobody here"}>
          {({ p }) => (
            <button type="button" onClick={() => setOpen(p.key)} className="flex min-h-16 w-full items-center gap-3 py-2 text-left">
              <AlumniAvatar alum={p} className="h-10 w-10 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.full_name}</span>
                <span className="block truncate text-sm text-muted-foreground">{[ROLES[p.role], p.title, p.is_advisor && "Chapter advisor"].filter(Boolean).join(" · ")}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          )}
        </HomeList>
      </div>
      {chosen && <ManagePerson key={chosen.key} person={chosen} onClose={() => setOpen(null)} />}
    </AppLayout>
  );
};

export default AdminMembers;
