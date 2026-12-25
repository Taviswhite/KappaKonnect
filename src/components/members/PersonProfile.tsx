import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Linkedin, Mail, MessageCircle, Pencil, Phone, ShieldCheck, Star, X, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Picture } from "@/components/members/Leadership";
import { PersonPermissions } from "@/components/members/PersonPermissions";
import { PersonRole } from "@/components/members/PersonRole";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { OFFICES, isPerson, lineName, positionLabel, useLeadAdvisor, workOf, type Person } from "@/lib/directory";
import { useCan } from "@/lib/permissions";
import { formatCrossingDisplay } from "@/lib/utils";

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
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {hasMembership && (
        <div className="space-y-1.5">
          <Label htmlFor="person-title">Office or title</Label>
          <Input id="person-title" list="offices" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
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
      <div className="sheet-footer"><Button type="submit" disabled={!changed || saving} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">{saving ? "Saving…" : "Save"}</Button></div>
    </form>
  );
}

/** Role, access and title. Each part shows only to people the database would let use it. */
function Manage({ person, onBack, onClose }: { person: Person; onBack: () => void; onClose: () => void }) {
  const { hasRole } = useAuth();
  const canManage = useCan("manage_members");
  const roles = hasRole("admin") && person.key.startsWith("m:");
  return (
    <>
      <DialogHeader>
        <button type="button" onClick={onBack} className="-ml-2 flex min-h-11 w-fit items-center gap-2 px-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Profile</button>
        <DialogTitle className="break-words">{person.full_name}</DialogTitle>
        <DialogDescription className="sr-only">Role and access</DialogDescription>
      </DialogHeader>
      {roles && <PersonRole key={person.role} person={person} onRemoved={onClose} />}
      {roles && person.role !== "admin" && <PersonPermissions userId={person.user_id!} />}
      {canManage && <ManagePerson person={person} onSaved={onBack} />}
    </>
  );
}

const TILE = "flex min-h-16 flex-1 flex-col items-center justify-center gap-1.5 rounded-xl bg-muted/60 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Someone's page in the directory: a large photo, ways to reach them, and what they share. */
export function PersonProfile({ person, onClose }: { person: Person; onClose: () => void }) {
  const { user, hasRole } = useAuth();
  const canManage = useCan("manage_members");
  const [managing, setManaging] = useState(false);
  const mine = !!user && person.user_id === user.id;
  const linkedin = person.linkedin_url && /^https:\/\//i.test(person.linkedin_url) ? person.linkedin_url : null;
  const reach = ([
    [person.phone && `tel:${person.phone}`, "Call", Phone], [person.phone && `sms:${person.phone}`, "Text", MessageCircle],
    [person.email && `mailto:${person.email}`, "Email", Mail], [linkedin, "LinkedIn", Linkedin],
  ] as [string | null, string, LucideIcon][]).filter(([href]) => href);
  const facts = ([
    ["Committees", person.committees.join(", ")], ["Line", person.line_label ? lineName(person) : null], ["Crossing", formatCrossingDisplay(person)],
    ["Class", person.graduation_year && person.graduation_year >= 1900 ? String(person.graduation_year) : null], ["Degree", person.degree], ["Work", workOf(person)],
    ["Career field", workOf(person) === person.industry ? null : person.industry], ["Location", person.location],
  ] as [string, string | null][]).filter(([, value]) => value);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent hideClose={!managing} className="sm:max-w-md">
        {managing ? <Manage person={person} onBack={() => setManaging(false)} onClose={onClose} /> : (
          <>
            <div className="relative -mx-6 -mt-6 h-[46dvh] max-h-[26rem] min-h-64 overflow-hidden">
              <Picture person={person} className="h-full w-full text-7xl" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-6 pb-5 pt-20 text-white">
                <DialogTitle className="break-words text-2xl font-bold">{person.full_name}</DialogTitle>
                <DialogDescription className="mt-1 flex items-center gap-1.5 text-base text-white/85">
                  {positionLabel(person) ?? (person.role === "alumni" ? "Alumni" : "Member")}
                  {person.is_featured && <Star className="h-4 w-4 fill-current" aria-label="Featured" />}
                </DialogDescription>
              </div>
              <DialogClose asChild><Button size="icon" aria-label="Close" className="absolute right-4 top-4 rounded-full bg-black/50 text-white hover:bg-black/70"><X className="!size-5" /></Button></DialogClose>
            </div>
            {reach.length > 0 && !mine && (
              <div className="flex gap-2">
                {reach.map(([href, label, Icon]) => (
                  <a key={label} href={href!} className={TILE} {...(label === "LinkedIn" ? { target: "_blank", rel: "noopener noreferrer" } : {})}><Icon className="h-5 w-5 text-brand" aria-hidden="true" />{label}</a>
                ))}
              </div>
            )}
            {mine && <Button variant="secondary" asChild><Link to="/profile"><Pencil />Edit my profile</Link></Button>}
            {person.bio && <p className="whitespace-pre-line break-words">{person.bio}</p>}
            {facts.length > 0 && (
              <dl className="divide-y divide-border">
                {facts.map(([name, value]) => <div key={name} className="flex justify-between gap-4 py-3"><dt className="shrink-0 text-muted-foreground">{name}</dt><dd className="min-w-0 break-words text-right">{value}</dd></div>)}
              </dl>
            )}
            {person.alumni_id && (hasRole("admin") || hasRole("e_board")) && <Button variant="outline" asChild><Link to={`/alumni/${person.alumni_id}`}><Pencil />Edit alumni details</Link></Button>}
            {(canManage || (hasRole("admin") && person.key.startsWith("m:"))) && <Button variant="outline" onClick={() => setManaging(true)}><ShieldCheck />Role and access</Button>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
