import { useQuery } from "@tanstack/react-query";
import { BarChart3, Building2, ChevronRight, Download, History, Images, ListChecks, Megaphone, Scale, Users, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { downloadCsv } from "@/lib/csv";
import { positionLabel, useDirectory } from "@/lib/directory";
import { usePermissions } from "@/lib/permissions";

const Administration = () => {
  const { activeChapter, hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const { data: people } = useDirectory();
  const { data: waiting } = useQuery({
    queryKey: ["admin-waiting", activeChapter?.id, isAdmin],
    queryFn: async () => {
      const chapter = activeChapterId();
      const [joining, posts, violations] = await Promise.all([
        isAdmin ? supabase.from("chapter_memberships").select("id", { count: "exact", head: true }).eq("chapter_id", chapter).eq("status", "pending") : null,
        supabase.from("posts").select("id", { count: "exact", head: true }).eq("chapter_id", chapter).eq("status", "pending"),
        supabase.from("violations").select("id", { count: "exact", head: true }).eq("chapter_id", chapter).is("resolved_at", null),
      ]);
      const error = joining?.error ?? posts.error ?? violations.error;
      if (error) throw error;
      return { joining: joining?.count ?? 0, posts: posts.count ?? 0, violations: violations.count ?? 0 };
    },
  });
  const isOfficer = isAdmin || hasRole("e_board");
  const { data: permissions = [] } = usePermissions();
  const links: [string, string, LucideIcon, boolean, (string | false)?][] = [
    ["Chapter settings and committees", "/admin/chapter", Building2, isOfficer, !!waiting?.joining && `${waiting.joining} asking to join`],
    ["Members and roles", "/members", Users, isOfficer],
    ["Posts", "/admin/posts", Images, permissions.includes("moderate_feed"), !!waiting?.posts && `${waiting.posts} to review`],
    ["Announcements", "/admin/announcements", Megaphone, permissions.includes("manage_announcements")],
    ["Objectives", "/admin/objectives", ListChecks, permissions.includes("manage_requirements")],
    ["Analytics", "/analytics", BarChart3, permissions.includes("view_analytics")],
    ["Violations", "/admin/violations", Scale, isOfficer, !!waiting?.violations && `${waiting.violations} open`],
    ["Activity log", "/admin/log", History, isOfficer],
  ];
  const exportMembers = () => {
    if (!people) return void toast.error("Members are still loading");
    downloadCsv("members.csv", [["Name", "Position", "Role", "Email", "Phone", "Committees"], ...people.map((p) => [p.full_name, positionLabel(p) ?? "", p.role, p.email ?? "", p.phone ?? "", p.committees.join("; ")])]);
  };
  const row = "flex min-h-14 w-full items-center gap-3 py-2 text-left font-medium transition-colors hover:bg-muted/50";
  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="flex min-h-11 items-center text-2xl font-bold">Administration</h1>
        <ul className="divide-y divide-border">
          {links.filter(([, , , show]) => show).map(([label, to, Icon, , note]) => <li key={to}><Link to={to} className={row}><Icon className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" /><span className="min-w-0 flex-1">{label}</span>{note && <span className="shrink-0 text-sm text-gold">{note}</span>}<ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" /></Link></li>)}
          {isOfficer && <li><button type="button" onClick={exportMembers} className={row}><Download className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />Export members</button></li>}
        </ul>
      </div>
    </AppLayout>
  );
};

export default Administration;
