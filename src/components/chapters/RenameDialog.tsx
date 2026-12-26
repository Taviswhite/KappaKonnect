import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RenameDialog({ what, name, onSave, onClose }: { what: string; name: string; /** True once saved. */ onSave: (name: string) => Promise<boolean>; onClose: () => void }) {
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); const done = await onSave(value.trim()); setBusy(false); if (done) onClose(); };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Rename {what}</DialogTitle><DialogDescription className="sr-only">{name}</DialogDescription></DialogHeader>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="space-y-2"><Label htmlFor="rename">Name</Label><Input id="rename" maxLength={80} value={value} onChange={(e) => setValue(e.target.value)} /></div>
          <div className="sheet-footer"><Button type="submit" size="lg" className="w-full" disabled={busy || !value.trim() || value.trim() === name}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
