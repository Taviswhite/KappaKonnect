import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Linkedin, Mail, Phone, Plus, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { CreateAlumniDialog } from "@/components/dialogs/CreateAlumniDialog";
import { Leadership } from "@/components/members/Leadership";
import { PersonRole } from "@/components/members/PersonRole";
import { PersonPermissions } from "@/components/members/PersonPermissions";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { MEMBER_VIEWS, OFFICES, groupPeople, isPerson, leadersOf, lineName, positionLabel, useDirectory, useLeadAdvisor, type MemberView, type Person } from "@/lib/directory";
import { useCan } from "@/lib/permissions";
import { formatCrossingDisplay } from "@/lib/utils";

const EMPTY: Record<MemberView, string> = {
  active: "No members", eboard: "No E-Board members", officers: "No officers", advisors: "No chapter advisors", alumni: "No alumni",
};
const work = (p: Person) => [p.current_position, p.current_company].filter(Boolean).join(", ") || p.industry;

function PersonRow({ person, onOpen }: { person: Person; onOpen: () => void }) {
  const detail = [formatCrossingDisplay(person), person.role === "alumni" ? work(person) : person.committees.filter((c) => !person.chairs.includes(c)).join(", ")].filter(Boolean).join(" · ");
  const position = positionLabel(person) ?? (person.role === "alumni" ? "Alumni" : null);
  return (
    <button type="button" onClick={onOpen} className="flex min-h-16 w-full items-center gap-3 py-2 text-left transition-colors hover:bg-muted/50">
      <AlumniAvatar alum={person} className="h-12 w-12 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{person.full_name}</span>
          {person.is_featured && <Star className="h-3.5 w-3.5 shrink-0 fill-current text-gold" aria-label="Featured" />}
        </span>
        {position && <span className="block truncate text-sm text-gold">{position}</span>}
        {detail && <span className="block truncate text-sm text-muted-foreground">{detail}</span>}
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}

function ManagePerson({ person, onSaved }: { person: Person; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(person.title ?? "");
  const [advisor, setAdvisor] = useState(person.is_advisor);
  const { data: lead } = useLeadAdvisor();
  const isLead = advisor && isPerson(person, lead);
  const [leads, setLeads] = useState<boolean | null>(null);
  const wantsLead = advisor && (leads ?? isLead);
  const [saving, setSaving] = useState(false);
  const hasMembership = person.key.startsWith("m:");
  const changed = title.trim() !== (person.title ?? "") || advisor !== person.is_advisor || wantsLead !== isLead;

  const save = async () => {
    setSaving(true);
    const chapter = activeChapterId();
    const results = await Promise.all([
      hasMembership && title.trim() !== (person.title ?? "")
        ? supabase.rpc("set_member_title", { _chapter_id: chapter, _user_id: person.user_id!, _title: title.trim() }) : null,
      advisor !== person.is_advisor
        ? supabase.rpc("set_chapter_advisor", {
            _chapter_id: chapter, _is_advisor: advisor,
            _user_id: (hasMembership ? person.user_id : null) as string, _alumni_id: person.alumni_id as string,
          }) : null,
    ]);
    // Only an advisor can be put at the top, so this waits for the change above.
    if (!results.some((r) => r?.error) && wantsLead !== isLead) {
      results.push(await supabase.rpc("set_lead_advisor", { _chapter_id: chapter, _person: (wantsLead ? person.user_id ?? person.alumni_id : null) as string }));
    }
    setSaving(false);
    if (results.some((r) => r?.error)) return void toast.error("Could not save");
    await queryClient.invalidateQueries({ queryKey: ["lead-advisor"] });
    await queryClient.invalidateQueries({ queryKey: ["directory"] });
    onSaved();
  };

  return (
    <form className="space-y-4 border-t border-border pt-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {hasMembership && (
        <div className="space-y-1.5">
          <Label htmlFor="person-title">Office or title</Label>
          <Input id="person-title" className="h-11" list="offices" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          <datalist id="offices">{OFFICES.map((o) => <option key={o} value={o} />)}</datalist>
        </div>
      )}
      <div className="flex min-h-11 items-center justify-between gap-4">
        <Label htmlFor="person-advisor">Chapter advisor</Label>
        <Switch id="person-advisor" checked={advisor} onCheckedChange={setAdvisor} />
      </div>
      {advisor && (
        <div className="flex min-h-11 items-center justify-between gap-4">
          <Label htmlFor="person-lead">Show beside the Polemarch</Label>
          <Switch id="person-lead" checked={wantsLead} onCheckedChange={setLeads} />
        </div>
      )}
      <Button type="submit" disabled={!changed || saving} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">{saving ? "Saving…" : "Save"}</Button>
    </form>
  );
}

function PersonDialog({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const canManage = useCan("manage_members");
  const { hasRole } = useAuth();
  if (!person) return null;
  const facts = ([
    ["Line", person.line_label ? lineName(person) : null], ["Crossing", formatCrossingDisplay(person)], ["Committees", person.committees.join(", ")],
    ["Class", person.graduation_year ? String(person.graduation_year) : null], ["Work", work(person)], ["Location", person.location],
  ] as [string, string | null][]).filter(([, value]) => value);
  const linkedin = person.linkedin_url && /^https:\/\//i.test(person.linkedin_url) ? person.linkedin_url : null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader className="flex-row items-center gap-4 space-y-0 text-left">
          <AlumniAvatar alum={person} className="h-16 w-16 shrink-0" />
          <div className="min-w-0">
            <DialogTitle className="break-words text-xl">{person.full_name}</DialogTitle>
            <DialogDescription className="text-gold">{positionLabel(person) ?? (person.role === "alumni" ? "Alumni" : "Member")}</DialogDescription>
          </div>
        </DialogHeader>
        {person.bio && <p className="whitespace-pre-line">{person.bio}</p>}
        {facts.length > 0 && (
          <dl className="divide-y divide-border border-y border-border">
            {facts.map(([name, value]) => (
              <div key={name} className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">{name}</dt><dd className="text-right">{value}</dd></div>
            ))}
          </dl>
        )}
        {(person.email || person.phone || linkedin) && (
          <div className="flex gap-2">
            {person.email && <Button variant="outline" className="h-11 flex-1" asChild><a href={`mailto:${person.email}`}><Mail className="mr-2 h-4 w-4" />Email</a></Button>}
            {person.phone && <Button variant="outline" className="h-11 flex-1" asChild><a href={`tel:${person.phone}`}><Phone className="mr-2 h-4 w-4" />Call</a></Button>}
            {linkedin && <Button variant="outline" size="icon" className="h-11 w-11" asChild><a href={linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn"><Linkedin className="h-4 w-4" /></a></Button>}
          </div>
        )}
        {person.alumni_id && <Button variant="outline" className="h-11" asChild><Link to={`/alumni/${person.alumni_id}`}>Alumni profile</Link></Button>}
        {hasRole("admin") && person.key.startsWith("m:") && <PersonRole key={`${person.key}:${person.role}`} person={person} onRemoved={onClose} />}
        {hasRole("admin") && person.key.startsWith("m:") && person.role !== "admin" && <PersonPermissions userId={person.user_id!} />}
        {canManage && <ManagePerson key={person.key} person={person} onSaved={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

const Members = () => {
  const { hasRole } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") ?? "") in MEMBER_VIEWS ? (params.get("view") as MemberView) : "active";
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [committee, setCommittee] = useState("");
  const [open, setOpen] = useState<Person | null>(null);
  const { data: people, isLoading, isError, refetch } = useDirectory();
  const { data: lead } = useLeadAdvisor();
  const committees = [...new Set((people ?? []).flatMap((p) => p.committees))].sort();
  // The pictures head the whole chapter; a search or filter is a plain list.
  const leaders = people && view === "active" && !committee && !search.trim() ? leadersOf(people, lead) : null;
  const groups = [...(leaders ? [{ heading: "Chapter advisors", people: leaders.advisors }] : []), ...groupPeople(leaders?.rest ?? people ?? [], view, search, view === "alumni" ? "" : committee)].filter((g) => g.people.length > 0);

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Members</h1>
          {view === "alumni" && (hasRole("admin") || hasRole("e_board")) && (
            <CreateAlumniDialog><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />Alumni</Button></CreateAlumniDialog>
          )}
        </div>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Search members" placeholder="Search members" className="h-11 pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <FilterMenu className="max-w-[50%]" sections={[
            { label: "Show", value: view, onChange: (v) => { setSearch(""); setParams(v === "active" ? {} : { view: v }, { replace: true }); }, options: Object.entries(MEMBER_VIEWS) },
            ...(committees.length > 0 && view !== "alumni"
              ? [{ label: "Committee", value: committee, onChange: setCommittee, options: [["", "All committees"], ...committees.map((c) => [c, c])] as [string, string][] }] : []),
          ]} />
        </div>
        {isLoading ? <div className="h-64 animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" />
          : isError ? <div role="alert" className="flex items-center justify-between py-4"><p className="font-medium">Could not load members</p><Button variant="outline" className="h-11" onClick={() => refetch()}>Retry</Button></div>
          : !groups.length && !leaders ? <p className="py-8 text-muted-foreground">{search.trim() || committee ? "No matches" : EMPTY[view]}</p>
          : <>
            {leaders && <Leadership leaders={leaders} onOpen={setOpen} />}
            {groups.map((g) => (
            <section key={g.heading ?? "all"}>
              {g.heading && <h2 className="border-b-2 border-crimson py-2 text-base font-semibold">{g.heading}</h2>}
              <ul className="divide-y divide-border">
                {g.people.map((p) => <li key={p.key}><PersonRow person={p} onOpen={() => setOpen(p)} /></li>)}
              </ul>
            </section>
            ))}
          </>}
      </div>
      <PersonDialog person={open} onClose={() => setOpen(null)} />
    </AppLayout>
  );
};

export default Members;
