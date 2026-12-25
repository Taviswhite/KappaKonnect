import { activeChapterId } from "@/lib/active-chapter";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  Calendar,
  CheckSquare,
  Megaphone,
  MessageSquare,
  Users,
} from "lucide-react";
import { HomeList, HomeSection } from "./HomeSection";

type ActivityType = "announcement" | "event" | "task" | "message" | "member" | "system";

interface ActivityItem {
  id: string;
  type: ActivityType | "task_assigned";
  title: string;
  message: string | null;
  link: string | null;
  createdAt: string;
  read?: boolean;
}

function getActivityIcon(type: ActivityItem["type"]) {
  switch (type) {
    case "announcement":
      return <Megaphone className="w-5 h-5 text-gold shrink-0" />;
    case "event":
      return <Calendar className="w-5 h-5 text-gold shrink-0" />;
    case "task":
    case "task_assigned":
      return <CheckSquare className="w-5 h-5 text-gold shrink-0" />;
    case "message":
      return <MessageSquare className="w-5 h-5 text-gold shrink-0" />;
    case "member":
      return <Users className="w-5 h-5 text-gold shrink-0" />;
    case "system":
    default:
      return <Bell className="w-5 h-5 text-gold shrink-0" />;
  }
}

export function RecentActivity() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const notificationsQuery = useQuery({
    queryKey: ["recent-activity-notifications", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const { data, error } = await supabase
        .from("notifications")
        .select("id, title, message, type, link, read, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(25);
      if (error) throw error;
      return (data || []) as Array<{
        id: string;
        title: string;
        message: string;
        type: ActivityType;
        link: string | null;
        read: boolean;
        created_at: string;
      }>;
    },
    enabled: !!user?.id,
    refetchInterval: 30_000,
  });
  const assignedTasksQuery = useQuery({
    queryKey: ["recent-activity-tasks", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const { data, error } = await supabase
        .from("tasks")
        .select("id, title, created_at")
        .eq("chapter_id", activeChapterId())
        .eq("assigned_to", user.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return (data || []) as Array<{ id: string; title: string; created_at: string }>;
    },
    enabled: !!user?.id,
    refetchInterval: 30_000,
  });

  const notifications = notificationsQuery.data ?? [];
  const assignedTasks = assignedTasksQuery.data ?? [];
  const refetchNotifications = notificationsQuery.refetch;
  const refetchAssignedTasks = assignedTasksQuery.refetch;

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel("recent-activity-updates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          refetchNotifications();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `assigned_to=eq.${user.id}`,
        },
        () => {
          refetchAssignedTasks();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, refetchNotifications, refetchAssignedTasks]);

  const realActivities: ActivityItem[] = [
    ...notifications.map((n) => ({
      id: n.id,
      type: n.type as ActivityItem["type"],
      title: n.title,
      message: n.message || null,
      link: n.link || "/notifications",
      createdAt: n.created_at,
      read: n.read,
    })),
    ...assignedTasks.map((t) => ({
      id: `task-${t.id}`,
      type: "task_assigned" as const,
      title: "Task assigned to you",
      message: t.title,
      link: "/tasks",
      createdAt: t.created_at,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 4);

  return (
    <HomeSection title="Activity" to="/notifications">
      <HomeList
        items={realActivities}
        isLoading={notificationsQuery.isLoading || assignedTasksQuery.isLoading}
        isError={notificationsQuery.isError || assignedTasksQuery.isError}
        onRetry={() => { refetchNotifications(); refetchAssignedTasks(); }}
        empty="No recent activity"
      >
        {(activity) => (
          <button
            type="button"
            onClick={() => {
              if (!activity.link) return;
              if (activity.link.startsWith("http")) window.open(activity.link, "_blank", "noopener");
              else navigate(activity.link);
            }}
            className="flex min-h-[72px] w-full items-center gap-3 py-3 text-left transition-colors hover:bg-muted/50"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted">{getActivityIcon(activity.type)}</span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-1 font-semibold text-foreground">{activity.title}</span>
              {activity.message && <span className="line-clamp-1 text-sm text-muted-foreground">{activity.message}</span>}
              <span className="block text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}
              </span>
            </span>
            {activity.read === false && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" role="img" aria-label="Unread" />}
          </button>
        )}
      </HomeList>
    </HomeSection>
  );
}
