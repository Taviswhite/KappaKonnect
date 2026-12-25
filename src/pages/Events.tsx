import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, List, Plus, SlidersHorizontal } from "lucide-react";
import { EventCalendar } from "@/components/events/EventCalendar";
import { EventDialog } from "@/components/events/EventDialog";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { EVENT_VIEWS, eventsInView, kindLabel, useMyRsvps, type ChapterEvent, type EventView } from "@/lib/events";
import { useImageUrls } from "@/lib/media";
import { formatIn, zoneLabel } from "@/lib/time";
import { cn } from "@/lib/utils";

const EMPTY: Record<EventView, string> = {
  upcoming: "No upcoming events", meetings: "No meetings", chapter: "No chapter events", past: "No past events", mine: "No RSVPs",
};
// Short enough that every tab fits on a phone; the full name is read aloud.
const TAB: Record<EventView, string> = { upcoming: "Upcoming", meetings: "Meetings", chapter: "Chapter", past: "Past", mine: "RSVPs" };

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
  const zone = activeChapter!.timezone;
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") ?? "") in EVENT_VIEWS ? (params.get("view") as EventView) : "upcoming";
  const type = params.get("type") ?? "";
  const asCalendar = params.get("layout") === "calendar";
  const [day, setDay] = useState<string | null>(null);
  const { data: rsvps = new Map<string, string>() } = useMyRsvps();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["all-events"],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("*").eq("chapter_id", activeChapterId()).order("start_time", { ascending: false }).limit(500);
      if (error) throw error;
      return data;
    },
  });
  const { upcoming, past } = eventsInView(data ?? [], view, rsvps, type);
  const shown = [...upcoming, ...past];
  const types = [...new Set([...(data ?? []).map(kindLabel), ...(type ? [type] : [])])].sort();
  const image = useImageUrls(shown.slice(0, 60).map((e) => e.cover_path ?? e.flyer_path));

  const set = (key: string, value: string | null) =>
    setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });
  const list = (items: ChapterEvent[], empty: string) => (
    <HomeList items={data && items} isLoading={isLoading} isError={isError} onRetry={refetch} empty={type && !items.length ? "No matches" : empty}>
      {(e) => <EventRow event={e} zone={zone} image={image(e.cover_path ?? e.flyer_path)} rsvp={rsvps.get(e.id)} />}
    </HomeList>
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Events</h1>
          <EventDialog defaultStart={asCalendar && day ? new Date(`${day}T18:00`) : undefined}>
            <Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />New</Button>
          </EventDialog>
        </div>

        <nav aria-label="Events shown" className="flex justify-between border-b border-border sm:justify-start sm:gap-6">
          {(Object.keys(EVENT_VIEWS) as EventView[]).map((key) => (
            <button key={key} type="button" aria-pressed={view === key} aria-label={EVENT_VIEWS[key]} onClick={() => set("view", key === "upcoming" ? null : key)}
              className={cn("min-h-11 min-w-11 border-b-2 text-sm font-medium transition-colors",
                view === key ? "border-crimson text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {TAB[key]}
            </button>
          ))}
        </nav>

        <div className="flex items-center justify-between gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className={cn("h-11 min-w-0", type && "border-gold")}><SlidersHorizontal className="mr-2 h-4 w-4 shrink-0" /><span className="truncate">{type || "All types"}</span></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[200px]">
              <DropdownMenuRadioGroup value={type} onValueChange={(v) => set("type", v || null)}>
                {["", ...types].map((t) => <DropdownMenuRadioItem key={t} value={t} className="min-h-11">{t || "All types"}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <div role="group" aria-label="Layout" className="flex shrink-0 overflow-hidden rounded-md border border-input">
            {([["List", List, null], ["Calendar", CalendarDays, "calendar"]] as const).map(([label, Icon, value]) => {
              const active = asCalendar === (value === "calendar");
              return (
                <button key={label} type="button" aria-pressed={active} onClick={() => set("layout", value)}
                  className={cn("flex h-11 items-center gap-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}>
                  <Icon className="h-4 w-4" aria-hidden="true" />{label}
                </button>
              );
            })}
          </div>
        </div>

        {asCalendar ? (
          <EventCalendar events={shown} zone={zone} day={day} onDay={setDay}>{(items) => list(items, "No events this day")}</EventCalendar>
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
