import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";

export type ChapterEvent = Tables<"events">;

export const MEETING_TYPES = { general: "General meeting", e_board: "E-Board meeting", committee: "Committee meeting", special: "Special meeting" } as const;
export const CATEGORIES = { service: "Service", social: "Social", program: "Program", fundraiser: "Fundraiser", other: "Other" } as const;

export const EVENT_VIEWS = { all: "All events", upcoming: "Upcoming", meetings: "Meetings", chapter: "Chapter events", past: "Past", mine: "My RSVPs" } as const;
export type EventView = keyof typeof EVENT_VIEWS;

type Kind = Pick<ChapterEvent, "event_type" | "meeting_type">;

// Older records only have event_type, where a missing value meant a meeting.
export const isMeeting = (e: Kind) => !!e.meeting_type || ["meeting", "executive", "committee"].includes(e.event_type ?? "meeting");

export function kindLabel(e: Kind): string {
  if (e.meeting_type) return MEETING_TYPES[e.meeting_type as keyof typeof MEETING_TYPES] ?? "Meeting";
  if (e.event_type === "executive") return MEETING_TYPES.e_board;
  if (e.event_type === "committee") return MEETING_TYPES.committee;
  if (isMeeting(e)) return "Meeting";
  return CATEGORIES[e.event_type as keyof typeof CATEGORIES] ?? "Event";
}

export const hasEnded = (e: Pick<ChapterEvent, "start_time" | "end_time">, now = new Date()) => new Date(e.end_time || e.start_time) < now;

/** Same default window as the database, which has the final say. */
export function checkInWindowOpen(e: Pick<ChapterEvent, "start_time" | "end_time" | "checkin_opens_at" | "checkin_closes_at" | "status">, now = Date.now()) {
  const start = Date.parse(e.start_time);
  const opens = e.checkin_opens_at ? Date.parse(e.checkin_opens_at) : start - 30 * 60_000;
  const closes = e.checkin_closes_at ? Date.parse(e.checkin_closes_at) : (e.end_time ? Date.parse(e.end_time) : start + 120 * 60_000) + 15 * 60_000;
  return e.status !== "cancelled" && now >= opens && now <= closes;
}

/** Upcoming soonest first, then past most recent first. */
export function eventsInView<T extends Kind & Pick<ChapterEvent, "id" | "start_time" | "end_time">>(
  events: T[], view: EventView, rsvps: Map<string, string>, type = "", now = new Date(),
): { upcoming: T[]; past: T[] } {
  const shown = events
    .filter((e) => {
      if (type && kindLabel(e) !== type) return false;
      if (view === "meetings") return isMeeting(e);
      if (view === "chapter") return !isMeeting(e);
      if (view === "mine") return ["going", "maybe"].includes(rsvps.get(e.id) ?? "");
      return true;
    })
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
  return {
    upcoming: view === "past" ? [] : shown.filter((e) => !hasEnded(e, now)),
    past: view === "upcoming" ? [] : shown.filter((e) => hasEnded(e, now)).reverse(),
  };
}

/** Every event of the chapter the reader may see. */
export function useEvents() {
  return useQuery({
    queryKey: ["all-events"],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("*").eq("chapter_id", activeChapterId()).order("start_time", { ascending: false }).limit(500);
      if (error) throw error;
      return data;
    },
  });
}

/** Shows or hides the entry point; the database applies the same rule to every insert. */
export function useCanCreateEvents(): boolean {
  const { user, activeChapter } = useAuth();
  const { data = false } = useQuery({
    queryKey: ["can-add-events", user?.id, activeChapter?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("can_add_events", { _chapter_id: activeChapterId() });
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!activeChapter,
  });
  return data;
}

export function useMyRsvps() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-rsvps", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("rsvps").select("event_id, status").eq("user_id", user!.id);
      if (error) throw error;
      return new Map(data.map((r) => [r.event_id, r.status]));
    },
  });
}
