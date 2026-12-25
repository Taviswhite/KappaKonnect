import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAuth, type AppRole } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import type { Person } from "@/lib/directory";

const ROLES: Record<AppRole, string> = { member: "Member", committee_chairman: "Committee chair", e_board: "E-Board", admin: "Admin", alumni: "Alumni" };

/** Role and removal. Chapter admins only, and never on oneself for removal. */
export function PersonRole({ person, onRemoved }: { person: Person; onRemoved: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<AppRole>(person.role);
  const [saving, setSaving] = useState(false);
  const mine = person.user_id === user?.id;
  const refresh = () => Promise.all([["directory"], ["my-permissions"], ["member-permissions"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const save = async () => {
    setSaving(true);
    const { error } = await supabase.rpc("set_chapter_member_role", { _chapter_id: activeChapterId(), _user_id: person.user_id!, _role: role });
    setSaving(false);
    if (error) { setRole(person.role); return void toast.error(/at least one admin/.test(error.message) ? "A chapter needs at least one admin" : "Could not change the role"); }
    toast.success("Role changed");
    await refresh();
  };
  const remove = async () => {
    const { data, error } = await supabase.from("chapter_memberships").delete().eq("chapter_id", activeChapterId()).eq("user_id", person.user_id!).select("id");
    if (error || !data.length) return void toast.error("Could not remove them");
    await refresh();
    onRemoved();
  };
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <div className="space-y-1.5"><Label htmlFor="person-role">Role</Label>
        <div className="flex gap-2">
          <select id="person-role" value={role} onChange={(e) => setRole(e.target.value as AppRole)} className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">{Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {role !== person.role && <Button className="h-11" disabled={saving} onClick={save}>Change</Button>}
        </div>
        {mine && role !== "admin" && <p className="text-sm text-destructive">You will lose admin access.</p>}</div>
      {!mine && (
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="outline" className="h-11 w-full text-destructive">Remove from chapter</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Remove {person.full_name}?</AlertDialogTitle><AlertDialogDescription>They lose access to this chapter, their title, permissions and committees. Their account and past records are kept, and they can join again with the join code.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Remove</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
