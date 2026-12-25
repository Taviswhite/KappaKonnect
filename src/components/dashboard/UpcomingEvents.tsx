import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { HomeSection, HomeList } from "./HomeSection";

const whenFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

export function UpcomingEvents() {
  const { data: events, isLoading, isError, refetch } = useQuery({
    queryKey: ["upcoming-events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, start_time, event_type, location")
        .eq("chapter_id", activeChapterId())
        .gte("start_time", new Date().toISOString())
        .order("start_time", { ascending: true })
        .limit(3);
      if (error) throw error;
      return data;
    },
  });

  return (
    <HomeSection title="Coming up" to="/events">
      <HomeList isLoading={isLoading} isError={isError} onRetry={refetch} empty="No upcoming events" items={events}>
        {(event) => {
          const start = new Date(event.start_time);
          return (
            <Link to="/events" className="flex min-h-[76px] items-center gap-3 p-3 transition-colors hover:bg-muted/50">
              <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-crimson text-crimson-foreground">
                <span className="text-[11px] font-medium uppercase">{format(start, "MMM")}</span>
                <span className="text-lg font-bold leading-tight">{format(start, "d")}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-semibold text-foreground">{event.title}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {[whenFormat.format(start), event.location].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 rounded-full border border-border px-2.5 py-1 text-xs font-medium capitalize text-muted-foreground">
                {event.event_type || "meeting"}
              </span>
            </Link>
          );
        }}
      </HomeList>
    </HomeSection>
  );
}
