import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Share } from "lucide-react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { usePush } from "@/lib/push";
import { isNative } from "@/lib/site";

const TYPES = [["announcements_enabled", "Announcements"], ["events_enabled", "Events"], ["tasks_enabled", "Tasks"]] as const;

export function InstallSteps() {
  return <p>To get notifications on this iPhone, tap <Share className="inline h-4 w-4 align-text-bottom" aria-hidden="true" /> Share in Safari, choose Add to Home Screen, then open KappaKonnect from there.</p>;
}

export function NotificationSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const push = usePush();
  const [busy, setBusy] = useState(false);
  const queryKey = ["notification-preferences", user?.id];
  const { data } = useQuery({
    queryKey,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("notification_preferences").select("announcements_enabled, events_enabled, tasks_enabled").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data ?? { announcements_enabled: true, events_enabled: true, tasks_enabled: true };
    },
  });
  const choose = async (key: (typeof TYPES)[number][0], on: boolean) => {
    const next = { ...data!, [key]: on };
    queryClient.setQueryData(queryKey, next);
    const { error } = await supabase.from("notification_preferences").upsert({ user_id: user!.id, ...next }, { onConflict: "user_id" });
    if (error) { toast.error("Could not save"); await queryClient.invalidateQueries({ queryKey }); }
  };
  const toggle = async (on: boolean) => {
    setBusy(true);
    try { await (on ? push.turnOn() : push.turnOff()); } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };

  return (
    <section aria-label="Notification settings" className="divide-y divide-border rounded-lg border border-border px-4">
      {push.state === "install" ? <div className="py-4 text-sm"><InstallSteps /></div>
        : push.state === "blocked" ? <p className="py-4 text-sm">Notifications are blocked. Allow them for KappaKonnect in your device's settings.</p>
        : push.state === "unsupported" ? <p className="py-4 text-sm">{isNative() ? "Notifications are not available in this app yet. You will still see them inside KappaKonnect." : "This browser cannot receive notifications."}</p>
        : (
          <div className="flex min-h-14 items-center justify-between gap-4">
            <Label htmlFor="push-on">Notifications on this device</Label>
            <Switch id="push-on" checked={push.state === "on"} disabled={busy || !push.state} onCheckedChange={toggle} />
          </div>
        )}
      {data && TYPES.map(([key, label]) => (
        <div key={key} className="flex min-h-14 items-center justify-between gap-4">
          <Label htmlFor={key}>{label}</Label>
          <Switch id={key} checked={data[key] ?? true} onCheckedChange={(on) => choose(key, on)} />
        </div>
      ))}
    </section>
  );
}
