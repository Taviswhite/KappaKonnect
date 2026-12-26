import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PersonPermissions } from "@/components/members/PersonPermissions";
import { PersonRole } from "@/components/members/PersonRole";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { OFFICES, isPerson, onEBoard, useLeadAdvisor, type Person } from "@/lib/directory";
import { useCan } from "@/lib/permissions";

function TitleForm({ person, onSaved }: { person: Person; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(person.title ?? "");
  const [custom, setCustom] = useState(!!person.title && !OFFICES.includes(person.title));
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
          <select id="person-title" className="field" value={custom ? "other" : title} onChange={(e) => { setCustom(e.target.value === "other"); setTitle(e.target.value === "other" ? "" : e.target.value); }}>
            <option value="">None</option>{OFFICES.map((o) => <option key={o} value={o}>{o}</option>)}<option value="other">Another title</option>
          </select>
          {custom && <Input aria-label="Title" placeholder="Title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />}
          {onEBoard(person) && !title.trim() && <p className="text-sm text-brand">Everyone on the E-Board needs a title.</p>}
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

/** Role, access and title, opened from Administration. Each part shows only to people the database would let use it. */
export function ManagePerson({ person, onClose }: { person: Person; onClose: () => void }) {
  const { hasRole } = useAuth();
  const canManage = useCan("manage_members");
  const roles = hasRole("admin") && person.key.startsWith("m:");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle className="break-words">{person.full_name}</DialogTitle><DialogDescription className="sr-only">Role, permissions and title</DialogDescription></DialogHeader>
        {roles && <PersonRole key={person.role} person={person} onRemoved={onClose} />}
        {roles && person.role !== "admin" && <PersonPermissions userId={person.user_id!} />}
        {canManage && <TitleForm person={person} onSaved={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
