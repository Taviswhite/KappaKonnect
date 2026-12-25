import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { EventDialog } from "@/components/events/EventDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { hasEnded, useMyRsvps } from "@/lib/events";
import { formatIn, zoneLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import { HomeList, HomeSection } from "./HomeSection";

export function UpcomingEvents() {
  const { activeChapter } = useAuth();
  const zone = activeChapter!.timezone;
  const { data: rsvps } = useMyRsvps();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["upcoming-events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events").select("id, title, start_time, end_time, location")
        .eq("chapter_id", activeChapterId()).eq("status", "scheduled")
        // Reaches back a day so an event that is still running stays listed.
        .gte("start_time", new Date(Date.now() - 86_400_000).toISOString())
        .order("start_time", { ascending: true }).limit(20);
      if (error) throw error;
      return data;
    },
  });
  const events = data?.filter((e) => !hasEnded(e)).slice(0, 4).map((e, i) => ({ ...e, next: i === 0 }));

  return (
    <HomeSection title="Events" to="/events" action={
      <EventDialog><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="New event"><Plus className="h-5 w-5" /></Button></EventDialog>
    }>
      <HomeList items={events} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No upcoming events">
        {(event) => {
          const rsvp = rsvps?.get(event.id);
          return (
            <Link to={`/events/${event.id}`}
              className={cn("grid grid-cols-[3.25rem_1fr] items-center gap-4 transition-colors",
                event.next ? "my-3 rounded-lg bg-crimson px-4 py-5 text-crimson-foreground hover:bg-crimson/90" : "min-h-16 py-3 hover:bg-muted/50")}>
              <span className="text-center leading-none">
                <span className={cn("block text-sm font-semibold", !event.next && "text-gold")}>{formatIn(event.start_time, zone, { month: "short" })}</span>
                <span className={cn("mt-1 block font-bold tabular-nums", event.next ? "text-4xl" : "text-2xl")}>{formatIn(event.start_time, zone, { day: "numeric" })}</span>
              </span>
              <span className="min-w-0">
                <span className={cn("line-clamp-2 font-semibold", event.next && "text-lg leading-snug")}>{event.title}</span>
                <span className={cn("block truncate text-sm", !event.next && "text-muted-foreground")}>
                  {[`${formatIn(event.start_time, zone, { weekday: "short", hour: "numeric", minute: "2-digit" })} ${zoneLabel(event.start_time, zone)}`,
                    event.location, rsvp === "going" ? "Going" : rsvp === "maybe" ? "Maybe" : null].filter(Boolean).join(" · ")}
                </span>
              </span>
            </Link>
          );
        }}
      </HomeList>
    </HomeSection>
  );
}
