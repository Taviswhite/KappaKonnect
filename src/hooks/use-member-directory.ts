import { activeChapterId } from "@/lib/active-chapter";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type DirectoryMember = Database["public"]["Functions"]["get_member_directory"]["Returns"][number];

export const MEMBER_DIRECTORY_QUERY_KEY = ["member-directory"] as const;

// Direct SELECTs on `profiles` only return the caller's own row for ordinary
// members (RLS protects email/phone). Anything that lists other members must go
// through get_member_directory(), which masks contact fields server-side.
export async function fetchMemberDirectory(): Promise<DirectoryMember[]> {
  const { data, error } = await supabase.rpc("get_member_directory", { _chapter_id: activeChapterId() });
  if (error) throw error;
  return (data ?? []).slice().sort((a, b) => a.full_name.localeCompare(b.full_name));
}

export function useMemberDirectory(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: MEMBER_DIRECTORY_QUERY_KEY,
    queryFn: fetchMemberDirectory,
    staleTime: 5 * 60 * 1000,
    enabled: options.enabled ?? true,
  });
}

export function useMemberLookup(options: { enabled?: boolean } = {}) {
  const query = useMemberDirectory(options);
  const byUserId = useMemo(() => new Map((query.data ?? []).map((m) => [m.user_id, m])), [query.data]);
  return { ...query, byUserId };
}
