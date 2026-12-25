import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Check } from "lucide-react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EventCard } from "@/components/ui/card-24";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { personById, useDirectory } from "@/lib/directory";
import { hasEnded, kindLabel, useMyRsvps, type ChapterEvent } from "@/lib/events";
import { useImageUrls } from "@/lib/media";
import { formatIn, zoneLabel } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Everyone going to this chapter's events, by event. */
function useGoing() {
  return useQuery({
    queryKey: ["going"],
    queryFn: async () => {
      const { data, error } = await supabase.from("rsvps").select("event_id, user_id, events!inner(chapter_id)")
        .eq("events.chapter_id", activeChapterId()).eq("status", "going").order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      const byEvent = new Map<string, string[]>();
      for (const r of data) byEvent.set(r.event_id, [...(byEvent.get(r.event_id) ?? []), r.user_id]);
      return byEvent;
    },
  });
}

export function EventCards({ events, zone }: { events: ChapterEvent[]; zone: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Keeps the filter for when the event is closed again.
  const { search } = useLocation();
  const { data: mine } = useMyRsvps();
  const { data: going } = useGoing();
  const { data: people = [] } = useDirectory();
  const image = useImageUrls(events.slice(0, 60).map((e) => e.cover_path ?? e.flyer_path));
  const rsvp = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      const { error } = on
        ? await supabase.from("rsvps").upsert({ event_id: id, user_id: user!.id, status: "going" }, { onConflict: "user_id,event_id" })
        : await supabase.from("rsvps").delete().eq("event_id", id).eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: (_, { id }) => Promise.all([["my-rsvps"], ["going"], ["event-rsvps", id]].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    onError: () => toast.error("Could not save your RSVP"),
  });

  return (
    <ul className="grid gap-4 py-4 sm:grid-cols-2">
      {events.map((e) => {
        const cancelled = e.status === "cancelled";
        const ids = going?.get(e.id) ?? [];
        const isGoing = mine?.get(e.id) === "going";
        return (
          <li key={e.id}>
            <EventCard
              to={`/events/${e.id}${search}`}
              title={e.title}
              category={cancelled ? "Cancelled" : kindLabel(e)}
              muted={cancelled}
              description={e.description}
              image={image(e.cover_path ?? e.flyer_path)}
              month={formatIn(e.start_time, zone, { month: "short" })}
              day={formatIn(e.start_time, zone, { day: "numeric" })}
              time={`${formatIn(e.start_time, zone, { weekday: "short", hour: "numeric", minute: "2-digit" })}${e.end_time ? ` – ${formatIn(e.end_time, zone, { hour: "numeric", minute: "2-digit" })}` : ""} ${zoneLabel(e.start_time, zone)}`}
              location={e.location}
              attendees={ids.flatMap((id) => personById(people, id) ?? []).map((p) => ({ name: p.full_name, avatar: p.avatar_url }))}
              attendeeLabel={ids.length ? `${ids.length} going` : undefined}
              action={!cancelled && !hasEnded(e) && (
                <Button aria-pressed={isGoing} aria-label={`${isGoing ? "Cancel RSVP to" : "RSVP to"} ${e.title}`} disabled={rsvp.isPending && rsvp.variables?.id === e.id}
                  onClick={() => rsvp.mutate({ id: e.id, on: !isGoing })} variant={isGoing ? "outline" : "default"}
                  className={cn("h-11 rounded-full transition-transform motion-safe:active:scale-95", !isGoing && "bg-crimson text-crimson-foreground hover:bg-crimson/90")}>
                  {isGoing ? <Check className="mr-1.5 h-4 w-4" /> : <CalendarPlus className="mr-1.5 h-4 w-4" />}{isGoing ? "Going" : "RSVP"}
                </Button>
              )}
            />
          </li>
        );
      })}
    </ul>
  );
}
