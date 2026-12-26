import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CalendarDays, List, Plus, Search } from "lucide-react";
import { EventCalendar } from "@/components/events/EventCalendar";
import { EventCards } from "@/components/events/EventCards";
import { EventSheet } from "@/components/events/EventSheet";
import { EventDialog } from "@/components/events/EventDialog";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { EVENT_VIEWS, eventsInView, kindLabel, useEvents, useMyRsvps, type ChapterEvent, type EventView } from "@/lib/events";
import { matches } from "@/lib/search";
import { cn } from "@/lib/utils";

const EMPTY: Record<EventView, string> = {
  all: "No events", upcoming: "No upcoming events", meetings: "No meetings", chapter: "No chapter events", past: "No past events", mine: "No RSVPs",
};

const Events = () => {
  const { activeChapter } = useAuth();
  const zone = activeChapter!.timezone;
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") ?? "") in EVENT_VIEWS ? (params.get("view") as EventView) : "all";
  const type = params.get("type") ?? "";
  const asCalendar = params.get("layout") === "calendar";
  const [day, setDay] = useState<string | null>(null);
  const { data: rsvps = new Map<string, string>() } = useMyRsvps();
  const { data, isLoading, isError, refetch } = useEvents();
  const [search, setSearch] = useState("");
  const wanted = search.trim() ? data?.filter((e) => matches(search, [e.title, e.location, e.description, kindLabel(e)])) : data;
  const { upcoming, past } = eventsInView(wanted ?? [], view, rsvps, type);
  const shown = [...upcoming, ...past];
  const types = [...new Set([...(data ?? []).map(kindLabel), ...(type ? [type] : [])])].sort();

  const set = (key: string, value: string | null) =>
    setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });
  const list = (items: ChapterEvent[], empty: string) =>
    data && items.length ? <EventCards events={items} zone={zone} /> : (
      <HomeList items={data && []} isLoading={isLoading} isError={isError} onRetry={refetch} empty={type || search.trim() ? "No matches" : empty}>{() => null}</HomeList>
    );

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Search events" placeholder="Search events" className="h-11 min-h-11 pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <EventDialog defaultStart={asCalendar && day ? new Date(`${day}T18:00`) : undefined}><Button size="icon" className="shrink-0" aria-label="New event"><Plus className="!size-5" /></Button></EventDialog>
        </div>
        <div className="flex items-center gap-2">
          <FilterMenu sections={[
            { label: "Show", value: view, onChange: (v) => set("view", v === "all" ? null : v), options: Object.entries(EVENT_VIEWS) },
            { label: "Type", value: type, onChange: (v) => set("type", v || null), options: [["", "All types"], ...types.map((t): [string, string] => [t, t])] },
          ]} />
          <div role="group" aria-label="Layout" className="ml-auto flex shrink-0 overflow-hidden rounded-xl border border-border">
            {([["List", List, null], ["Calendar", CalendarDays, "calendar"]] as const).map(([label, Icon, value]) => {
              const active = asCalendar === (value === "calendar");
              return (
                <button key={label} type="button" aria-pressed={active} onClick={() => set("layout", value)}
                  className={cn("flex h-11 items-center gap-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}>
                  <Icon className="h-4 w-4" aria-hidden="true" /><span className="sr-only sm:not-sr-only">{label}</span>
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
                {upcoming.length > 0 && <h2 className="section-title py-2">Past</h2>}
                {list(past, "")}
              </section>
            )}
          </>
        )}
      </div>
      {id && <EventSheet key={id} id={id} onClose={() => navigate({ pathname: "/events", search: params.toString() }, { replace: true })} />}
    </AppLayout>
  );
};

export default Events;
