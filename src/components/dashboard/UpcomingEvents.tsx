import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { cn } from "@/lib/utils";
import { HomeList } from "./HomeSection";

const zone = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" });
const zoneName = (d: Date) => zone.formatToParts(d).find((p) => p.type === "timeZoneName")?.value;

/** Seven-day strip over an agenda. No day selected means everything ahead. */
export function UpcomingEvents() {
  const [selected, setSelected] = useState<Date | null>(null);
  const today = startOfDay(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  const { data: events, isLoading, isError, refetch } = useQuery({
    queryKey: ["upcoming-events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, start_time, event_type, location")
        .eq("chapter_id", activeChapterId())
        .gte("start_time", startOfDay(new Date()).toISOString())
        .order("start_time", { ascending: true })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });

  const on = (day: Date) => events?.filter((e) => isSameDay(new Date(e.start_time), day)) ?? [];
  const shown = selected ? on(selected) : events?.filter((e) => new Date(e.start_time) >= new Date()).slice(0, 4);

  return (
    <section aria-labelledby="calendar-heading" className="overflow-hidden rounded-lg border border-border">
      <div className="bg-crimson px-3 pb-3 pt-1 text-crimson-foreground">
        <div className="flex min-h-11 items-center justify-between">
          <h2 id="calendar-heading" className="text-base font-semibold">{format(today, "MMMM yyyy")}</h2>
          <Link to="/events?layout=calendar" className="flex min-h-11 items-center text-sm underline-offset-4 hover:underline">Calendar</Link>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const count = on(day).length;
            const active = !!selected && isSameDay(day, selected);
            return (
              <button
                key={day.toISOString()}
                type="button"
                aria-pressed={active}
                aria-label={`${format(day, "EEEE, MMMM d")}, ${count} ${count === 1 ? "event" : "events"}`}
                onClick={() => setSelected(active ? null : day)}
                className={cn(
                  "flex h-16 flex-col items-center justify-center rounded-md transition-colors duration-200",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-foreground",
                  active ? "bg-crimson-foreground text-crimson" : "hover:bg-crimson-foreground/10",
                )}
              >
                <span className="text-[11px] font-medium">{format(day, "EEE")}</span>
                <span className="text-lg font-bold tabular-nums leading-tight">{format(day, "d")}</span>
                <span aria-hidden="true" className={cn("mt-0.5 h-1 w-4 rounded-full", count ? "bg-accent" : "bg-transparent")} />
              </button>
            );
          })}
        </div>
      </div>
      <HomeList bare isLoading={isLoading} isError={isError} onRetry={refetch} empty={selected ? "No events this day" : "No upcoming events"} items={shown}>
        {(event) => {
          const start = new Date(event.start_time);
          return (
            <Link to={`/events/${event.id}`} className="grid min-h-16 grid-cols-[4.75rem_1fr] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
              <span className="text-sm tabular-nums leading-snug">
                <span className="block font-semibold text-gold">{format(start, "MMM d")}</span>
                <span className="block text-muted-foreground">{format(start, "h:mm a")}</span>
              </span>
              <span className="min-w-0 border-l border-border pl-4">
                <span className="line-clamp-2 font-semibold text-foreground">{event.title}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {[zoneName(start), event.location].filter(Boolean).join(" · ")}
                </span>
              </span>
            </Link>
          );
        }}
      </HomeList>
    </section>
  );
}
