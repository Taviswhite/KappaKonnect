import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, isPast } from "date-fns";
import { Circle, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { activeChapterId } from "@/lib/active-chapter";
import { cn } from "@/lib/utils";
import { HomeList, HomeSection } from "./HomeSection";

export function TaskList() {
  const { user } = useAuth();
  const { data: tasks, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-tasks", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("id, title, status, due_date")
        .eq("chapter_id", activeChapterId())
        .eq("assigned_to", user!.id)
        .neq("status", "completed")
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(4);
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  return (
    <HomeSection title="My tasks" to="/tasks">
      <HomeList items={tasks} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No open tasks">
        {(task) => {
          const Icon = task.status === "in_progress" ? Clock : Circle;
          const due = task.due_date ? new Date(task.due_date) : null;
          const overdue = !!due && isPast(due);
          return (
            <Link to="/tasks" className="flex min-h-14 items-center gap-3 py-3 transition-colors hover:bg-muted/50">
              <Icon className="h-5 w-5 shrink-0 text-gold" aria-label={task.status === "in_progress" ? "In progress" : "To do"} />
              <span className="line-clamp-2 min-w-0 flex-1 font-semibold text-foreground">{task.title}</span>
              {due && (
                <span className={cn("shrink-0 text-sm text-muted-foreground", overdue && "font-medium text-destructive")}>
                  {overdue ? "Overdue" : format(due, "MMM d")}
                </span>
              )}
            </Link>
          );
        }}
      </HomeList>
    </HomeSection>
  );
}
