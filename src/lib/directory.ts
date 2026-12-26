import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/contexts/AuthContext";
import { activeChapterId } from "@/lib/active-chapter";

/** A member or alumnus. Contact details are null when the viewer may not see them. */
export interface Person {
  key: string;
  user_id: string | null;
  alumni_id: string | null;
  full_name: string;
  avatar_url: string | null;
  role: AppRole;
  title: string | null;
  is_advisor: boolean;
  is_featured: boolean;
  committees: string[];
  /** Committees this person chairs. */
  chairs: string[];
  email: string | null;
  phone: string | null;
  phone_public: boolean;
  bio: string | null;
  degree: string | null;
  graduation_year: number | null;
  line_label: string | null;
  line_order: number | null;
  crossing_year: number | null;
  chapter: string | null;
  linkedin_url: string | null;
  current_company: string | null;
  current_position: string | null;
  industry: string | null;
  location: string | null;
  /** Offered to mentor members. */
  mentoring: boolean;
  mentoring_note: string | null;
}

export function useDirectory(enabled = true) {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["directory", activeChapter?.id],
    enabled: enabled && !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_directory", { _chapter_id: activeChapterId() });
      if (error) throw error;
      return data as Person[];
    },
  });
}

/** Alumni without an account have no user id, so a missing id must match nobody. */
export const personById = (people: Person[], id: string | null | undefined) => (id ? people.find((p) => p.user_id === id) : undefined);

export const ROLES: Record<AppRole, string> = { member: "Member", committee_chairman: "Committee chair", e_board: "E-Board", admin: "Admin", alumni: "Alumni" };

export const MEMBER_VIEWS = { all: "Everyone", active: "Current members", eboard: "E-Board", officers: "Officers", advisors: "Advisors", mentors: "Mentors", alumni: "Alumni" } as const;
export type MemberView = keyof typeof MEMBER_VIEWS;

export const onEBoard = (p: Person) => p.role === "admin" || p.role === "e_board";
const isOfficer = (p: Person) => p.role !== "alumni" && (!!p.title || p.role === "committee_chairman" || p.chairs.length > 0);

export function positionLabel(p: Person): string | null {
  if (p.title) return p.title;
  if (p.role === "admin") return "Admin";
  if (p.role === "e_board") return "E-Board";
  if (p.chairs.length) return `${p.chairs.join(", ")} chair`;
  if (p.role === "committee_chairman") return "Committee chair";
  if (p.is_advisor) return "Chapter advisor";
  return null;
}

/** "SPRING 2022 - Name" is shown as "Spring 2022". */
export function lineName(p: Person): string {
  const match = p.line_label?.trim().match(/^(spring|fall)\s+(\d{4})/i);
  return match ? `${match[1][0].toUpperCase()}${match[1].slice(1).toLowerCase()} ${match[2]}` : p.line_label?.trim() || "Other";
}
const year = (label: string) => Number(label.match(/\b(19|20)\d{2}\b/)?.[0] ?? 0);

export const workOf = (p: Person) => [p.current_position, p.current_company].filter(Boolean).join(", ") || p.industry;

/** Ranks people by the chapter's own order of titles; a title that is not on the list comes after them. */
const byTitle = (titles: string[]) => {
  const rank = new Map(titles.map((t, i) => [t.trim().toLowerCase(), i]));
  const of = (p: Person) => rank.get(p.title?.trim().toLowerCase() ?? "") ?? titles.length;
  return (a: Person, b: Person) => of(a) - of(b) || a.full_name.localeCompare(b.full_name);
};

export interface Group { heading: string | null; people: Person[] }

/** People for one filter, already in the sections they are shown in. Searching looks at everyone. */
export function groupPeople(people: Person[], view: MemberView, search = "", committee = "", titles: string[] = []): Group[] {
  const byOffice = byTitle(titles);
  const term = search.trim().toLowerCase();
  const found = people.filter((p) =>
    (!committee || p.committees.includes(committee))
    && (!term || [p.full_name, p.title, p.industry, p.current_company, p.current_position, p.location, lineName(p), ...p.committees].some((v) => v?.toLowerCase().includes(term))));
  if (term) return [{ heading: null, people: [...found].sort((a, b) => a.full_name.localeCompare(b.full_name)) }];
  if (view === "alumni") {
    const lines = new Map<string, Person[]>();
    for (const p of found.filter((x) => x.role === "alumni")) lines.set(lineName(p), [...(lines.get(lineName(p)) ?? []), p]);
    return [...lines].sort(([a], [b]) => year(b) - year(a))
      .map(([heading, group]) => ({ heading, people: group.sort((a, b) => (a.line_order ?? 999) - (b.line_order ?? 999) || a.full_name.localeCompare(b.full_name)) }));
  }
  const pick = (test: (p: Person) => boolean) => found.filter(test).sort(byOffice);
  if (view === "eboard") return [{ heading: null, people: pick(onEBoard) }];
  if (view === "officers") return [{ heading: null, people: pick(isOfficer) }];
  if (view === "advisors") return [{ heading: null, people: pick((p) => p.is_advisor) }];
  if (view === "mentors") return [{ heading: null, people: pick((p) => p.mentoring) }];
  if (view === "active") return [{ heading: null, people: pick((p) => p.role !== "alumni") }];
  // Everyone in one list, with alumni after the current members.
  return [{ heading: null, people: [...pick((p) => p.role !== "alumni"), ...pick((p) => p.role === "alumni")] }];
}

/** True when `id` is this person's account or alumni record. */
export const isPerson = (p: Person, id: string | null | undefined) => !!id && (p.user_id === id || p.alumni_id === id);

/** The advisor chosen to head the members page. */
export function useLeadAdvisor() {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["lead-advisor", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.from("chapters").select("lead_advisor").eq("id", activeChapterId()).single();
      if (error) throw error;
      return data.lead_advisor;
    },
  });
}

export interface Leaders { advisor: Person | undefined; /** Holds the chapter's first title. */ head: Person | undefined; headTitle: string | undefined; eboard: Person[] }

/** Who heads the members page: whoever holds the chapter's first title, and the advisor chosen for the top (`lead`) or else the first. Nobody is listed twice, and `rest` is everyone not shown above. */
export function leadersOf(people: Person[], lead?: string | null, titles: string[] = []): Leaders & { rest: Person[] } {
  const byOffice = byTitle(titles);
  const headTitle = titles[0];
  const head = headTitle ? people.find((p) => p.role !== "alumni" && p.title?.trim().toLowerCase() === headTitle.trim().toLowerCase()) : undefined;
  const all = people.filter((p) => p.is_advisor && p !== head).sort(byOffice);
  const advisor = all.find((p) => isPerson(p, lead)) ?? all[0];
  const eboard = people.filter((p) => onEBoard(p) && p !== head && p !== advisor).sort(byOffice);
  const shown = new Set([head, advisor, ...eboard]);
  return { advisor, head, headTitle, eboard, rest: people.filter((p) => !shown.has(p)) };
}
