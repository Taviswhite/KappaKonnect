import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

export async function fetchChapterRoles() {
  const { data, error } = await supabase
    .from("chapter_memberships")
    .select("user_id, role")
    .eq("chapter_id", activeChapterId())
    .eq("status", "active");
  if (error) throw error;
  return data;
}
