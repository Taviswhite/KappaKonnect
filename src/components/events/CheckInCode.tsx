import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QrCode, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { checkInUrl } from "@/lib/checkin";
import type { ChapterEvent } from "@/lib/events";
import { formatIn, zoneLabel } from "@/lib/time";

interface Issued { state: "open" | "not_open" | "closed" | "paused" | "cancelled"; code: string | null; opens_at: string; closes_at: string }

const REFRESH_MS = 20_000;
const CODE_LIFE_MS = 45_000;

function CodeScreen({ event, zone }: { event: ChapterEvent; zone: string }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const { data, dataUpdatedAt, isError, refetch } = useQuery({
    queryKey: ["checkin-code", event.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("issue_checkin_code", { _event_id: event.id });
      if (error) throw error;
      return data as unknown as Issued;
    },
    refetchInterval: REFRESH_MS,
    gcTime: 0,
    staleTime: 0,
  });
  const { data: count = 0 } = useQuery({
    queryKey: ["checkin-count", event.id],
    queryFn: async () => {
      const [members, guests] = await Promise.all([
        supabase.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("status", "present"),
        supabase.from("event_guests").select("id", { count: "exact", head: true }).eq("event_id", event.id).not("checked_in_at", "is", null),
      ]);
      if (members.error || guests.error) throw members.error ?? guests.error;
      return (members.count ?? 0) + (guests.count ?? 0);
    },
    refetchInterval: 5_000,
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    // Keeps the organizer's screen from dimming while people scan. Optional.
    let lock: { release: () => Promise<void> } | undefined;
    navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => undefined);
    return () => { window.clearInterval(timer); void lock?.release(); };
  }, []);

  const change = async (row: TablesUpdate<"events">) => {
    const { error } = await supabase.from("events").update(row).eq("id", event.id);
    if (error) return void toast.error("Could not change check-in");
    await Promise.all([refetch(), queryClient.invalidateQueries({ queryKey: ["event", event.id] })]);
  };

  const fresh = now - dataUpdatedAt < CODE_LIFE_MS;
  const at = (iso: string) => `${formatIn(iso, zone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ${zoneLabel(iso, zone)}`;

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-6 text-center">
      <DialogTitle className="text-xl">{event.title}</DialogTitle>
      <DialogDescription className="sr-only">Check-in code. It changes every 20 seconds.</DialogDescription>
      {data?.state === "open" && data.code && fresh ? (
        <div className="w-full max-w-[min(100%,60vh)] rounded-lg bg-white p-4">
          <QRCodeSVG value={checkInUrl(data.code)} size={512} level="M" className="h-auto w-full" />
        </div>
      ) : isError || (data && !fresh) ? (
        <div role="alert" className="space-y-3">
          <p className="font-medium">Could not load a new code</p>
          <Button variant="outline" className="h-11" onClick={() => refetch()}>Retry</Button>
        </div>
      ) : data ? (
        <p className="py-16 text-lg font-medium" role="status">
          {data.state === "not_open" ? `Opens ${at(data.opens_at)}` : data.state === "closed" ? `Closed ${at(data.closes_at)}`
            : data.state === "paused" ? "Check-in is paused" : "This event is cancelled"}
        </p>
      ) : (
        <div className="aspect-square w-full max-w-[60vh] animate-pulse rounded-lg bg-muted" role="status" aria-label="Loading" />
      )}
      <p><span className="text-3xl font-bold tabular-nums">{count}</span> <span className="text-muted-foreground">checked in</span></p>
      {data?.state === "not_open" && <Button className="h-11" variant="outline" onClick={() => change({ checkin_opens_at: new Date().toISOString() })}>Open now</Button>}
      {data?.state === "open" && <Button className="h-11" variant="outline" onClick={() => change({ checkin_paused: true })}>Pause</Button>}
      {data?.state === "paused" && <Button className="h-11" variant="outline" onClick={() => change({ checkin_paused: false })}>Resume</Button>}
    </div>
  );
}

export function CheckInCode({ event, zone }: { event: ChapterEvent; zone: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="h-12 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90"><QrCode className="mr-2 h-5 w-5" />Show check-in code</Button>
      </DialogTrigger>
      <DialogContent hideClose className="flex h-[100dvh] max-w-none flex-col items-center justify-center rounded-none border-0 p-6 sm:rounded-none">
        <DialogClose asChild>
          <Button variant="ghost" size="icon" aria-label="Close" className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] h-11 w-11"><X className="h-6 w-6" /></Button>
        </DialogClose>
        <CodeScreen event={event} zone={zone} />
      </DialogContent>
    </Dialog>
  );
}
