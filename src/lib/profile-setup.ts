import type { Tables } from "@/integrations/supabase/types";

/** What makes a profile useful to other members, in the order worth doing. */
const STEPS = [
  ["avatar_url", "Add a profile photo"], ["bio", "Write a short bio"], ["phone", "Add your phone number"],
  ["graduation_year", "Add your class year"], ["linkedin_url", "Add your LinkedIn"],
] as const satisfies readonly (readonly [keyof Tables<"profiles">, string])[];

/** How far along a profile is, or null once nothing is left. */
export function profileSetup(profile: Pick<Tables<"profiles">, (typeof STEPS)[number][0]>) {
  const left = STEPS.filter(([field]) => !String(profile[field] ?? "").trim());
  return left.length ? { done: STEPS.length - left.length, total: STEPS.length, next: left[0][1] } : null;
}
