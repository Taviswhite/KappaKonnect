import { useState } from "react";
import { Bell, X } from "lucide-react";
import { toast } from "sonner";
import { InstallSteps } from "@/components/notifications/NotificationSettings";
import { Button } from "@/components/ui/button";
import { usePush } from "@/lib/push";

const KEY = "kc_push_prompt_closed";

/** Asked once per device; Settings has the switch afterwards. */
export function NotificationPrompt() {
  const push = usePush();
  const [closed, setClosed] = useState(() => localStorage.getItem(KEY) === "1");
  const [busy, setBusy] = useState(false);
  if (closed || (push.state !== "off" && push.state !== "install")) return null;
  const close = () => { localStorage.setItem(KEY, "1"); setClosed(true); };
  const turnOn = async () => {
    setBusy(true);
    try { await push.turnOn(); toast.success("Notifications are on"); } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };
  return (
    <section aria-label="Notifications" className="flex items-center gap-3 rounded-lg border border-border py-2 pl-4 pr-1">
      <Bell className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        {push.state === "install" ? <InstallSteps /> : <Button variant="ghost" className="-ml-3 h-11 px-3 font-medium" disabled={busy} onClick={turnOn}>Turn on phone notifications</Button>}
      </div>
      <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label="Dismiss" onClick={close}><X className="h-4 w-4" /></Button>
    </section>
  );
}
