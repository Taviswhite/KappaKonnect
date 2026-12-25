import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";

export type Requirement = Tables<"requirements">;
export type Standing = { requirement_id: string; user_id: string; value: number | null; due_at: string; status: "met" | "open" | "missed" | "exempt" };

export const REQUIREMENT_KINDS = { events: "Attend events", attendance: "Attendance rate", tasks: "Finish assigned tasks", hosted: "Run events", document: "Sign a document", manual: "Credited by a leader" } as const;
export const EVENT_KINDS = { meeting: "Meetings", service: "Service", social: "Social", program: "Programs", fundraiser: "Fundraisers", other: "Other events" } as const;

export function useRequirements() {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["requirements", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.from("requirements").select("*").eq("chapter_id", activeChapterId()).order("due_at");
      if (error) throw error;
      return data;
    },
  });
}

/** One's own standing, or everyone's for those allowed to see it. Computed by the database from the records. */
export function useStandings(requirementId?: string) {
  const { user, activeChapter } = useAuth();
  return useQuery({
    queryKey: ["requirement-standings", activeChapter?.id, user?.id, requirementId ?? "current"],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("requirement_progress", { _chapter_id: activeChapterId(), _requirement_id: requirementId });
      if (error) throw error;
      return data as Standing[];
    },
  });
}

/** One person's share of the current requirements: those still running, and any missed in the last 30 days. Exemptions do not count. */
export function myProgress(requirements: Requirement[], standings: Standing[], me: string, now = Date.now()) {
  const own = standings
    .filter((s) => s.user_id === me && s.status !== "exempt")
    .filter((s) => Date.parse(s.due_at) > now || (s.status === "missed" && Date.parse(s.due_at) > now - 30 * 86_400_000))
    .flatMap((s) => requirements.filter((r) => r.id === s.requirement_id).map((r) => ({ r, s })))
    .sort((a, b) => Date.parse(a.s.due_at) - Date.parse(b.s.due_at));
  const left = own.filter(({ s }) => s.status !== "met");
  return { done: own.length - left.length, total: own.length, own, left };
}

export function amountLabel(r: Pick<Requirement, "kind" | "target" | "unit">, value: number | null): string {
  if (r.kind === "attendance") return `${value === null ? "No events yet" : `${value}%`} of ${r.target}%`.replace("No events yet of", "No events yet, goal");
  if (r.kind === "document") return value ? "Signed" : "Not signed";
  const noun = { events: "event", tasks: "task", hosted: "event run" }[r.kind];
  return `${value ?? 0} of ${r.target} ${noun ? (r.target === 1 ? noun : noun.replace(/^\w+/, "$&s")) : (r.unit ?? "")}`.trim();
}

/** The same in a few characters, for a one-line row. */
export function shortAmount(r: Pick<Requirement, "kind" | "target">, value: number | null): string {
  if (r.kind === "attendance") return value === null ? "–" : `${value}%`;
  if (r.kind === "document") return "To sign";
  return `${value ?? 0}/${r.target}`;
}

export function statusLabel(r: Pick<Requirement, "kind">, s: Pick<Standing, "status" | "due_at">, now = Date.now()): string {
  // A rate can still drop until the period ends.
  if (s.status === "met" && r.kind === "attendance" && Date.parse(s.due_at) > now) return "On track";
  return { met: "Done", open: "In progress", missed: "Missed", exempt: "Exempt" }[s.status];
}
