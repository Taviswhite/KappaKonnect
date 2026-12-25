import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import type { Person } from "@/lib/directory";

function OfferForm({ start, onDone }: { start: { mentoring: boolean; mentoring_note: string | null }; onDone: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Opening this from "Offer to mentor" means yes, so it starts on.
  const [on, setOn] = useState(true);
  const [note, setNote] = useState(start.mentoring_note ?? "");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const { data, error } = await supabase.from("profiles").update({ mentoring: on, mentoring_note: note.trim() || null }).eq("user_id", user!.id).select("id");
    setSaving(false);
    if (error || !data.length) return void toast.error("Could not save");
    await Promise.all([["directory"], ["own-sharing"], ["own-mentoring"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    toast.success(on ? "You're offering to mentor" : "You're no longer listed");
    onDone();
  };
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="flex min-h-11 items-center justify-between gap-4"><Label htmlFor="mentor-on">Open to mentoring</Label><Switch id="mentor-on" checked={on} onCheckedChange={setOn} /></div>
      <div className="space-y-2"><Label htmlFor="mentor-note">What you can help with</Label><Textarea id="mentor-note" rows={3} maxLength={300} placeholder="Resumes, law school, starting a business" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="sheet-footer"><Button type="submit" size="lg" className="w-full" disabled={saving}>{saving ? "Saving…" : "Save"}</Button></div>
    </form>
  );
}

export function OfferMentoring({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["own-mentoring", user?.id],
    enabled: open && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("mentoring, mentoring_note").eq("user_id", user!.id).single();
      if (error) throw error;
      return data;
    },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Offer to mentor</DialogTitle><DialogDescription>Members can send you a request. Your own contact details stay hidden unless you share them.</DialogDescription></DialogHeader>
        {data && <OfferForm start={data} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

export function AskMentor({ person, children }: { person: Person; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const send = async () => {
    setSending(true);
    const { error } = await supabase.rpc("ask_mentor", { _chapter_id: activeChapterId(), _mentor: person.user_id!, _message: text.trim() });
    setSending(false);
    if (error) return void toast.error(error.code === "54000" || error.code === "22023" ? error.message : "Could not send your request");
    toast.success("Request sent");
    setText("");
    setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Ask {person.full_name}</DialogTitle><DialogDescription>They get your message and your email address, so they can reply.</DialogDescription></DialogHeader>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <div className="space-y-2"><Label htmlFor="mentor-ask">What you'd like help with</Label><Textarea id="mentor-ask" rows={4} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></div>
          <div className="sheet-footer"><Button type="submit" size="lg" className="w-full" disabled={sending || text.trim().length < 10}>{sending ? "Sending…" : "Send request"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
