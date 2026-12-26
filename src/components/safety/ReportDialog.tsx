import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { REASONS, REPORT_KINDS, type ReportKind } from "@/lib/safety";

/** Tells chapter leaders about something. `children` is the button. */
export function ReportDialog({ kind, target, children }: { kind: ReportKind; target: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const send = async () => {
    setSending(true);
    const { error } = await supabase.rpc("report_content", { _chapter_id: activeChapterId(), _kind: kind, _target: target, _reason: reason, _details: details.trim() || undefined });
    setSending(false);
    if (error) return void toast.error(["P0002", "22023", "54000"].includes(error.code) ? error.message : "Could not send your report");
    toast.success("Report sent. Chapter leaders will review it.");
    setReason("");
    setDetails("");
    setOpen(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Report {REPORT_KINDS[kind].toLowerCase()}</DialogTitle><DialogDescription>Chapter leaders see your report. The person it is about does not.</DialogDescription></DialogHeader>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <div className="space-y-2"><Label htmlFor="report-reason">What is wrong</Label>
            <select id="report-reason" required className="field" value={reason} onChange={(e) => setReason(e.target.value)}><option value="">Choose a reason</option>{Object.entries(REASONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="report-details">Details (optional)</Label><Textarea id="report-details" rows={3} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} /></div>
          <div className="sheet-footer"><Button type="submit" size="lg" className="w-full" disabled={sending || !reason}>{sending ? "Sending…" : "Send report"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
