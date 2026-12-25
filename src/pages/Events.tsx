import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, List, Plus } from "lucide-react";
import { EventDialog } from "@/components/events/EventDialog";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { EVENT_VIEWS, eventsInView, kindLabel, useMyRsvps, type ChapterEvent, type EventView } from "@/lib/events";
import { useImageUrls } from "@/lib/media";
import { formatIn, toZonedInput, zoneLabel } from "@/lib/time";
import { cn } from "@/lib/utils";

const EMPTY: Record<EventView, string> = {
  upcoming: "No upcoming events", meetings: "No meetings", chapter: "No chapter events", past: "No past events", mine: "No RSVPs",
};
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function EventRow({ event, zone, image, rsvp }: { event: ChapterEvent; zone: string; image?: string; rsvp?: string }) {
  const cancelled = event.status === "cancelled";
  return (
    <Link to={`/events/${event.id}`} className="grid min-h-20 grid-cols-[3.25rem_1fr_auto] items-center gap-3 py-3 transition-colors hover:bg-muted/50">
      <span className="text-center leading-none">
        <span className="block text-sm font-semibold text-gold">{formatIn(event.start_time, zone, { month: "short" })}</span>
        <span className="mt-1 block text-2xl font-bold tabular-nums">{formatIn(event.start_time, zone, { day: "numeric" })}</span>
      </span>
      <span className="min-w-0 border-l border-border pl-3">
        <span className={cn("line-clamp-2 font-semibold", cancelled && "text-muted-foreground line-through")}>{event.title}</span>
        <span className="block truncate text-sm text-muted-foreground">
          {formatIn(event.start_time, zone, { weekday: "short", hour: "numeric", minute: "2-digit" })} {zoneLabel(event.start_time, zone)}
          {event.location && ` · ${event.location}`}
        </span>
        <span className="block truncate text-sm text-muted-foreground">
          {cancelled ? "Cancelled" : [kindLabel(event), rsvp === "going" ? "Going" : rsvp === "maybe" ? "Maybe" : null].filter(Boolean).join(" · ")}
        </span>
      </span>
      {image && <img src={image} alt="" loading="lazy" className="h-16 w-16 rounded-md object-cover" />}
    </Link>
  );
}

const Events = () => {
  const { activeChapter } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") ?? "") in EVENT_VIEWS ? (params.get("view") as EventView) : "upcoming";
  const asCalendar = params.get("layout") === "calendar";
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [day, setDay] = useState(() => dayKey(new Date()));
  const { data: rsvps = new Map<string, string>() } = useMyRsvps();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["all-events"],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("*").eq("chapter_id", activeChapterId()).order("start_time", { ascending: false }).limit(500);
      if (error) throw error;
      return data;
    },
  });
  const events = data ?? [];
  const zoneOf = (e: ChapterEvent) => e.timezone ?? activeChapter!.timezone;
  const keyOf = (e: ChapterEvent) => toZonedInput(e.start_time, zoneOf(e)).slice(0, 10);
  const { upcoming, past } = eventsInView(events, view, rsvps);
  // The calendar already separates past from future, so it covers both.
  const inCalendar = asCalendar ? eventsInView(events, view === "upcoming" || view === "past" ? "all" : view, rsvps) : { upcoming: [], past: [] };
  const calendarEvents = [...inCalendar.past, ...inCalendar.upcoming];
  const busy = new Set(calendarEvents.map(keyOf));
  const image = useImageUrls((asCalendar ? calendarEvents : [...upcoming, ...past]).slice(0, 60).map((e) => e.cover_path ?? e.flyer_path));

  const set = (key: string, value: string | null) =>
    setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });
  const list = (items: ChapterEvent[], empty: string) => (
    <HomeList items={data && items} isLoading={isLoading} isError={isError} onRetry={refetch} empty={empty}>
      {(e) => <EventRow event={e} zone={zoneOf(e)} image={image(e.cover_path ?? e.flyer_path)} rsvp={rsvps.get(e.id)} />}
    </HomeList>
  );
  const cells = [
    ...Array<null>(month.getDay()).fill(null),
    ...Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
  ];
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Events</h1>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" className="h-11 w-11" aria-label={asCalendar ? "Show list" : "Show calendar"} onClick={() => set("layout", asCalendar ? null : "calendar")}>
              {asCalendar ? <List className="h-5 w-5" /> : <CalendarDays className="h-5 w-5" />}
            </Button>
            <EventDialog defaultStart={asCalendar ? new Date(`${day}T18:00`) : undefined}>
              <Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />New</Button>
            </EventDialog>
          </div>
        </div>

        <nav aria-label="Event filters" className="-mx-3 flex gap-1 overflow-x-auto border-b border-border px-3 [scrollbar-width:none]">
          {Object.entries(EVENT_VIEWS).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => set("view", key === "upcoming" ? null : key)}
              className={cn("min-h-11 shrink-0 border-b-2 px-3 text-sm font-medium transition-colors",
                view === key ? "border-crimson text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {label}
            </button>
          ))}
        </nav>

        {asCalendar ? (
          <>
            <div className="rounded-lg border border-border p-2">
              <div className="flex items-center justify-between">
                <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft className="h-5 w-5" /></Button>
                <h2 className="text-base font-semibold" aria-live="polite">{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
                <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Next month" onClick={() => move(1)}><ChevronRight className="h-5 w-5" /></Button>
              </div>
              <div className="grid grid-cols-7">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1 text-center text-xs text-muted-foreground">{d}</span>)}
                {cells.map((d, i) => d ? (
                  <button key={i} type="button" aria-pressed={day === dayKey(d)} onClick={() => setDay(dayKey(d))}
                    aria-label={`${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}${busy.has(dayKey(d)) ? ", has events" : ""}`}
                    className={cn("flex h-11 flex-col items-center justify-center rounded-md text-sm tabular-nums transition-colors",
                      day === dayKey(d) ? "bg-crimson font-bold text-crimson-foreground" : "hover:bg-muted")}>
                    {d.getDate()}
                    <span aria-hidden="true" className={cn("mt-0.5 h-1 w-3 rounded-full", busy.has(dayKey(d)) ? "bg-accent" : "bg-transparent")} />
                  </button>
                ) : <span key={i} />)}
              </div>
            </div>
            {list(calendarEvents.filter((e) => keyOf(e) === day), "No events this day")}
          </>
        ) : view === "past" ? list(past, EMPTY.past) : (
          <>
            {(upcoming.length > 0 || !past.length) && list(upcoming, EMPTY[view])}
            {past.length > 0 && (
              <section>
                <h2 className="border-b-2 border-crimson py-2 text-base font-semibold">Past</h2>
                {list(past, "")}
              </section>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
};

export default Events;
