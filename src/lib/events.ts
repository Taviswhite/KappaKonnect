import { useAuth } from "@/contexts/AuthContext";

export const EVENT_TYPES = ["meeting", "service", "social", "executive"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export type EventScope = "all" | "upcoming" | "past";

export interface EventFilters {
  type: EventType | "all";
  scope: EventScope;
}

export const DEFAULT_EVENT_FILTERS: EventFilters = { type: "all", scope: "all" };

/**
 * `<input type="datetime-local">` yields a wall-clock string with no zone.
 * Sending it as-is makes Postgres read it as UTC, shifting events by the
 * user's offset. Interpret it in the device's zone and send an ISO instant.
 */
export function localInputToIso(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${value}`);
  return date.toISOString();
}

export function filterEvents<T extends { start_time: string; end_time?: string | null; event_type: string | null }>(
  events: T[],
  filters: EventFilters,
  now: Date = new Date(),
): T[] {
  return events.filter((e) => {
    const type = (e.event_type || "meeting") as string;
    if (filters.type !== "all" && type !== filters.type) return false;
    if (filters.scope === "all") return true;
    const ends = new Date(e.end_time || e.start_time).getTime();
    return filters.scope === "upcoming" ? ends >= now.getTime() : ends < now.getTime();
  });
}

export function useCanCreateEvents(): boolean {
  const { hasRole } = useAuth();
  return hasRole("admin") || hasRole("e_board") || hasRole("committee_chairman");
}
