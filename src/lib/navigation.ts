import {
  Bell, Calendar, CheckSquare, FileText, Home, Images, ListChecks, Megaphone, Settings, Shield, User, Users,
  type LucideIcon,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  badge?: number;
}

export function useUnreadCount() {
  const { user } = useAuth();
  const { data = 0 } = useQuery({
    queryKey: ["unread-notifications-count", user?.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user!.id)
        .eq("read", false);
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!user,
    refetchInterval: 30_000,
  });
  return data;
}

/** Documents waiting for this person's signature. */
export function useUnsignedCount() {
  const { user, activeChapter } = useAuth();
  const { data = 0 } = useQuery({
    queryKey: ["unsigned-documents", user?.id, activeChapter?.id],
    queryFn: async () => {
      const [documents, signed] = await Promise.all([
        supabase.from("documents").select("id").eq("chapter_id", activeChapterId()).eq("requires_signature", true),
        supabase.from("document_signatures").select("document_id").eq("user_id", user!.id),
      ]);
      const error = documents.error ?? signed.error;
      if (error) throw error;
      const done = new Set(signed.data?.map((s) => s.document_id));
      return (documents.data ?? []).filter((d) => !done.has(d.id)).length;
    },
    enabled: !!user && !!activeChapter,
    refetchInterval: 60_000,
  });
  return data;
}

/** The one navigation list, shared by the sidebar and the mobile bar. */
export function useNavigation(): { main: NavItem[]; more: NavItem[] } {
  const { user, hasRole } = useAuth();
  const isAlumni = hasRole("alumni");
  const unsigned = useUnsignedCount();
  const { data: openTasks = 0 } = useQuery({
    queryKey: ["my-open-task-count", user?.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("tasks")
        .select("id", { count: "exact", head: true })
        .eq("chapter_id", activeChapterId())
        .eq("assigned_to", user!.id)
        .neq("status", "completed");
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!user && !isAlumni,
    refetchInterval: 60_000,
  });

  const main: NavItem[] = [
    { label: "Home", path: "/", icon: Home },
    { label: "Events", path: "/events", icon: Calendar },
    { label: "Members", path: "/members", icon: Users },
  ];
  if (!isAlumni) main.push({ label: "Tasks", path: "/tasks", icon: CheckSquare, badge: openTasks });

  const more: NavItem[] = [
    { label: "Feed", path: "/feed", icon: Images },
    { label: "Announcements", path: "/announcements", icon: Megaphone },
    ...(isAlumni ? [] : [{ label: "Requirements", path: "/requirements", icon: ListChecks }]),
    { label: "Documents", path: "/documents", icon: FileText, badge: unsigned },
    { label: "Notifications", path: "/notifications", icon: Bell },
    { label: "Profile", path: "/profile", icon: User },
    { label: "Settings", path: "/settings", icon: Settings },
  ];
  if (hasRole("admin") || hasRole("e_board")) more.push({ label: "Administration", path: "/admin", icon: Shield });
  return { main, more };
}

/** A page inside a section, such as one event, keeps that section marked. */
export const isCurrent = (path: string, pathname: string) =>
  path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`) || (path === "/members" && pathname.startsWith("/alumni/"));
