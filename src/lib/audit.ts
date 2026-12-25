import type { Json } from "@/integrations/supabase/types";
import { formatIn } from "@/lib/time";

const DONE: Record<string, string> = {
  insert: "added", update: "changed", delete: "removed", approve: "approved", reject: "rejected", archive: "archived", feature: "featured on Home", unfeature: "removed from Home",
};
const KIND: Record<string, string> = { credit: "Credit given", exempt: "Exempt", extend: "More time given", events: "Attend events", attendance: "Attendance rate", document: "Sign a document", manual: "Credited by a leader" };
const sentence = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
/** The name the log keeps, in the words the app uses. */
export const words = (action: string) =>
  sentence(action.replace(/^requirement_record_/, "objective_progress_").replace(/^requirement_/, "objective_").replace(/_([a-z]+)$/, (all, w: string) => (DONE[w] ? ` ${DONE[w]}` : all)));
const ISO = /^\d{4}-\d\d-\d\dT/;
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
/** What it was about first, then the rest as short pairs; ids mean nothing to a reader. */
export const describe = (details: Json, zone: string) => {
  if (!details || typeof details !== "object" || Array.isArray(details)) return "";
  const { title, name, kind, note, reason, ...rest } = details as Record<string, Json>;
  const plain = [title, name, KIND[String(kind)] ?? null, note, reason].filter((v) => typeof v === "string" && v);
  const pairs = Object.entries(rest).filter(([, v]) => v !== null && v !== "" && typeof v !== "object" && !UUID.test(String(v)))
    .map(([k, v]) => `${sentence(k)}: ${ISO.test(String(v)) ? formatIn(String(v), zone, { month: "short", day: "numeric", year: "numeric" }) : v === true ? "yes" : v === false ? "no" : v}`);
  return [...plain, ...pairs].join(" · ");
};
