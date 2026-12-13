import {
  LayoutDashboard,
  Calendar,
  Users,
  MessageSquare,
  GraduationCap,
  CheckSquare,
  CalendarDays,
  QrCode,
  FileText,
  Settings,
  User,
  Bell,
  Shield,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { NavBar, type NavItem } from "@/components/ui/tubelight-navbar";
import { useMemo } from "react";

const mainNavItems: NavItem[] = [
  { name: "Dashboard", url: "/", icon: LayoutDashboard },
  { name: "Members", url: "/members", icon: Users },
  { name: "Alumni", url: "/alumni", icon: GraduationCap },
  { name: "Attendance", url: "/attendance", icon: QrCode },
];

const baseMoreNavItems: NavItem[] = [
  { name: "Events", url: "/events", icon: Calendar },
  { name: "Chat", url: "/chat", icon: MessageSquare },
  { name: "Tasks", url: "/tasks", icon: CheckSquare },
  { name: "Meetings", url: "/meetings", icon: CalendarDays },
  { name: "Documents", url: "/documents", icon: FileText },
  { name: "Notifications", url: "/notifications", icon: Bell },
  { name: "Profile", url: "/profile", icon: User },
  { name: "Settings", url: "/settings", icon: Settings },
];

export function AppNavBar() {
  const { hasRole } = useAuth();
  // Admin Panel: only for admin and e_board (not shown in nav as "admin account", just a management link)
  const canSeeAdminPanel = hasRole("admin") || hasRole("e_board");

  const moreNavItems = useMemo<NavItem[]>(
    () =>
      canSeeAdminPanel
        ? [...baseMoreNavItems, { name: "Admin Panel", url: "/admin", icon: Shield }]
        : baseMoreNavItems,
    [canSeeAdminPanel],
  );

  return (
    <NavBar
      items={mainNavItems}
      moreItems={moreNavItems}
      showAdmin={canSeeAdminPanel}
      alwaysBottom
    />
  );
}
