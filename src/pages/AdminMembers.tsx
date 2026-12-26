import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Search } from "lucide-react";
import { toast } from "sonner";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { ManagePerson } from "@/components/members/ManagePerson";
import { Button } from "@/components/ui/button";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { onEBoard, MEMBER_VIEWS, ROLES, groupPeople, useDirectory, type MemberView } from "@/lib/directory";
import { useTitles } from "@/lib/titles";

/** People whose access is paused. Only admins see and change this. */
function Suspended() {
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["suspended"],
    queryFn: async () => {
      const { data, error } = await supabase.from("chapter_memberships").select("id, user_id").eq("chapter_id", activeChapterId()).eq("status", "suspended");
      if (error) throw error;
      if (!data.length) return [];
      const { data: names, error: failed } = await supabase.from("profiles").select("user_id, full_name").in("user_id", data.map((m) => m.user_id));
      if (failed) throw failed;
      return data.map((m) => ({ id: m.id, name: names.find((n) => n.user_id === m.user_id)?.full_name ?? "Member" }));
    },
  });
  const restore = async (id: string) => {
    const { data: done, error } = await supabase.from("chapter_memberships").update({ status: "active" }).eq("id", id).select("id");
    if (error || !done.length) return void toast.error("Could not restore them");
    await Promise.all([["suspended"], ["directory"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  if (!data.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="section-title">Suspended</h2>
      <ul className="panel divide-y divide-border px-4">
        {data.map((m) => <li key={m.id} className="flex min-h-16 items-center justify-between gap-3"><span className="truncate font-medium">{m.name}</span><Button variant="outline" onClick={() => restore(m.id)}>Restore</Button></li>)}
      </ul>
    </section>
  );
}

/** Where roles, permissions, titles and advisors are set. The directory itself only shows people. */
const AdminMembers = () => {
  const { hasRole } = useAuth();
  const { data: people, isLoading, isError, refetch } = useDirectory();
  const [search, setSearch] = useState("");
  const [view, setView] = useState<MemberView>("active");
  const [open, setOpen] = useState<string | null>(null);
  const titles = (useTitles().data ?? []).map((t) => t.name);
  const shown = people && groupPeople(people, view, search, "", titles).flatMap((g) => g.people).map((p) => ({ id: p.key, p }));
  const chosen = people?.find((p) => p.key === open);
  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-4">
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
                <span className="block truncate text-sm text-muted-foreground">{[ROLES[p.role], p.title, p.is_advisor && "Chapter advisor"].filter(Boolean).join(" · ")}{onEBoard(p) && !p.title && <span className="text-brand"> · Needs a title</span>}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          )}
        </HomeList>
        {hasRole("admin") && <Suspended />}
      </div>
      {chosen && <ManagePerson key={chosen.key} person={chosen} onClose={() => setOpen(null)} />}
    </AppLayout>
  );
};

export default AdminMembers;
