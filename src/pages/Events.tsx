import { activeChapterId } from "@/lib/active-chapter";
import { useMemo, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, ChevronLeft, ChevronRight, MapPin, Clock, Plus, Filter, X, Check, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, isSameDay } from "date-fns";
import { CreateEventDialog } from "@/components/dialogs/CreateEventDialog";
import { useAuth } from "@/contexts/AuthContext";
import {
  DEFAULT_EVENT_FILTERS,
  EVENT_TYPES,
  filterEvents,
  type EventFilters,
  type EventScope,
  useCanCreateEvents,
} from "@/lib/events";

const typeColors: Record<string, string> = {
  meeting: "bg-primary/20 text-primary border-primary/30",
  service: "bg-green-500/20 text-green-400 border-green-500/30",
  social: "bg-accent/20 text-accent border-accent/30",
  executive: "bg-purple-500/20 text-purple-400 border-purple-500/30",
};

const daysOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function useMyRsvps(userId: string | undefined) {
  return useQuery({
    queryKey: ["my-rsvps", userId],
    enabled: !!userId,
    queryFn: async () => {
      if (!userId) return new Map<string, string>();
      const { data, error } = await supabase.from("rsvps").select("event_id, status").eq("user_id", userId);
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.event_id, r.status]));
    },
  });
}

const Events = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [filters, setFilters] = useState<EventFilters>(DEFAULT_EVENT_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const { user } = useAuth();
  const canCreate = useCanCreateEvents();
  const queryClient = useQueryClient();

  const { data: events = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["all-events"],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("*").eq("chapter_id", activeChapterId()).order("start_time", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: myRsvps = new Map<string, string>() } = useMyRsvps(user?.id);

  const rsvpMutation = useMutation({
    mutationFn: async ({ eventId, going }: { eventId: string; going: boolean }) => {
      if (!user) throw new Error("Not signed in");
      if (going) {
        const { error } = await supabase
          .from("rsvps")
          .upsert({ user_id: user.id, event_id: eventId, status: "going" }, { onConflict: "user_id,event_id" });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("rsvps").delete().eq("user_id", user.id).eq("event_id", eventId);
        if (error) throw error;
      }
    },
    onSuccess: (_d, { going }) => {
      queryClient.invalidateQueries({ queryKey: ["my-rsvps"] });
      toast.success(going ? "You're going!" : "RSVP cancelled");
    },
    onError: () => toast.error("Couldn't update your RSVP. Please try again."),
  });

  const visibleEvents = useMemo(() => filterEvents(events, filters), [events, filters]);
  const activeFilterCount = (filters.type !== "all" ? 1 : 0) + (filters.scope !== "all" ? 1 : 0);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days: Array<number | null> = [];
    for (let i = 0; i < firstDay.getDay(); i++) days.push(null);
    for (let i = 1; i <= lastDay.getDate(); i++) days.push(i);
    return days;
  };

  const getDateFromDay = (day: number) => new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
  const hasEvent = (day: number) => visibleEvents.some((e) => isSameDay(parseISO(e.start_time), getDateFromDay(day)));
  const selectedEvents = selectedDate ? visibleEvents.filter((e) => isSameDay(parseISO(e.start_time), selectedDate)) : [];

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground">Events</h1>
          </div>
          <div className="flex items-center gap-3">
            <Popover open={filterOpen} onOpenChange={setFilterOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm">
                  <Filter className="w-4 h-4 mr-2" aria-hidden="true" />
                  Filter
                  {activeFilterCount > 0 && (
                    <Badge className="ml-2 h-5 w-5 p-0 flex items-center justify-center bg-primary text-primary-foreground">
                      {activeFilterCount}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72" align="end">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold">Filters</h2>
                    {activeFilterCount > 0 && (
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setFilters(DEFAULT_EVENT_FILTERS)}>
                        <X className="w-3 h-3 mr-1" aria-hidden="true" />
                        Clear
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="event_filter_type">Type</Label>
                    <Select
                      value={filters.type}
                      onValueChange={(v) => setFilters((f) => ({ ...f, type: v as EventFilters["type"] }))}
                    >
                      <SelectTrigger id="event_filter_type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All types</SelectItem>
                        {EVENT_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t.charAt(0).toUpperCase() + t.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="event_filter_scope">When</Label>
                    <Select value={filters.scope} onValueChange={(v) => setFilters((f) => ({ ...f, scope: v as EventScope }))}>
                      <SelectTrigger id="event_filter_scope">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All events</SelectItem>
                        <SelectItem value="upcoming">Upcoming</SelectItem>
                        <SelectItem value="past">Past</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            {canCreate && (
              <CreateEventDialog defaultStart={selectedDate ?? undefined}>
                <Button variant="hero" size="sm">
                  <Plus className="w-4 h-4 mr-2" aria-hidden="true" />
                  Create Event
                </Button>
              </CreateEventDialog>
            )}
          </div>
        </div>

        {isError && (
          <div className="glass-card rounded-xl p-4 flex items-center justify-between gap-4" role="alert">
            <p className="text-sm text-destructive">Couldn't load events.</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card rounded-xl p-4 sm:p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-display font-bold" aria-live="polite">
                {months[currentDate.getMonth()]} {currentDate.getFullYear()}
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Previous month"
                  onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))}
                >
                  <ChevronLeft className="w-5 h-5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Next month"
                  onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))}
                >
                  <ChevronRight className="w-5 h-5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {daysOfWeek.map((day) => (
                <div key={day} className="text-center text-xs sm:text-sm font-medium text-muted-foreground py-2">
                  {day}
                </div>
              ))}
              {getDaysInMonth(currentDate).map((day, index) => {
                const isSelected = day !== null && selectedDate !== null && isSameDay(getDateFromDay(day), selectedDate);
                const dayHasEvent = day !== null && hasEvent(day);
                return (
                  <button
                    key={index}
                    onClick={() => day && setSelectedDate(getDateFromDay(day))}
                    disabled={!day}
                    aria-label={day ? `${format(getDateFromDay(day), "EEEE, MMMM d")}${dayHasEvent ? ", has events" : ""}` : undefined}
                    aria-pressed={isSelected}
                    className={cn(
                      "aspect-square rounded-lg flex flex-col items-center justify-center text-sm transition-all relative",
                      !day && "invisible",
                      isSelected ? "bg-primary text-primary-foreground glow-primary" : day ? "hover:bg-secondary" : "",
                      dayHasEvent && !isSelected && "bg-primary/10",
                    )}
                  >
                    {day}
                    {dayHasEvent && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-primary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-card rounded-xl p-4 sm:p-6">
            <h3 className="text-lg font-display font-bold mb-4">
              {selectedDate ? format(selectedDate, "EEEE, MMMM d") : "Select a date"}
            </h3>

            {isLoading ? (
              <div className="space-y-4" role="status" aria-label="Loading events">
                {[1, 2].map((i) => (
                  <div key={i} className="h-32 bg-secondary/30 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : selectedEvents.length > 0 ? (
              <ul className="space-y-4">
                {selectedEvents.map((event) => {
                  const eventType = event.event_type || "meeting";
                  const going = myRsvps.get(event.id) === "going";
                  const ended = new Date(event.end_time || event.start_time).getTime() < Date.now();
                  const pending = rsvpMutation.isPending && rsvpMutation.variables?.eventId === event.id;
                  return (
                    <li key={event.id} className="p-4 rounded-lg bg-secondary/50">
                      <Badge variant="outline" className={cn("text-xs capitalize mb-2", typeColors[eventType] || typeColors.meeting)}>
                        {eventType}
                      </Badge>
                      <h4 className="font-semibold text-foreground">{event.title}</h4>
                      {event.description && (
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-3">{event.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {format(parseISO(event.start_time), "h:mm a")}
                          {event.end_time && ` – ${format(parseISO(event.end_time), "h:mm a")}`}
                        </span>
                        {event.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            {event.location}
                          </span>
                        )}
                        {event.meeting_link && /^https:\/\//i.test(event.meeting_link) && (
                          <a
                            href={event.meeting_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-primary hover:underline"
                          >
                            <Video className="w-3 h-3" aria-hidden="true" />
                            Join link
                          </a>
                        )}
                      </div>
                      {!ended && (
                        <div className="flex items-center justify-end mt-4">
                          <Button
                            size="sm"
                            variant={going ? "outline" : "hero"}
                            disabled={pending || !user}
                            aria-pressed={going}
                            onClick={() => rsvpMutation.mutate({ eventId: event.id, going: !going })}
                          >
                            {going && <Check className="w-4 h-4 mr-1" aria-hidden="true" />}
                            {pending ? "Saving..." : going ? "Going · Cancel" : "RSVP"}
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" aria-hidden="true" />
                <p>{activeFilterCount > 0 ? "No events match your filters on this day" : "No events scheduled"}</p>
                {canCreate && selectedDate && (
                  <CreateEventDialog defaultStart={selectedDate}>
                    <Button variant="ghost" size="sm" className="mt-3">
                      <Plus className="w-4 h-4 mr-1" aria-hidden="true" />
                      Add an event this day
                    </Button>
                  </CreateEventDialog>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default Events;
