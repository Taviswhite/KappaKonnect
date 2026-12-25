import { activeChapterId } from "@/lib/active-chapter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CheckCircle2, Circle, Clock, MoreVertical, Calendar, Edit, Trash2, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { format } from "date-fns";
import { CreateTaskDialog } from "@/components/dialogs/CreateTaskDialog";
import { useAuth } from "@/contexts/AuthContext";

type TaskRow = Database["public"]["Tables"]["tasks"]["Row"];

const priorityColors: Record<string, string> = {
  high: "bg-destructive/20 text-destructive border-destructive/30",
  medium: "bg-accent/20 text-accent border-accent/30",
  low: "bg-muted text-muted-foreground border-muted",
};

const statusCycle: Record<string, string> = {
  todo: "in_progress",
  in_progress: "completed",
  completed: "todo",
};

const statusLabels: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  completed: "Completed",
};

const TASK_QUERY_KEYS = ["all-tasks", "open-tasks-count", "my-tasks", "admin-all-tasks", "admin-recent-tasks"];

export function TaskCard({ task }: { task: TaskRow }) {
  const queryClient = useQueryClient();
  const { user, hasRole } = useAuth();

  const isOfficer = hasRole("admin") || hasRole("e_board");
  const canAssign = isOfficer || hasRole("committee_chairman");
  // Mirrors the tasks RLS policies.
  const canEdit = !!user && (task.created_by === user.id || task.assigned_to === user.id || isOfficer);
  const canDelete = !!user && (task.created_by === user.id || isOfficer);

  const invalidate = () => {
    for (const key of TASK_QUERY_KEYS) queryClient.invalidateQueries({ queryKey: [key] });
  };

  const statusMutation = useMutation({
    mutationFn: async (newStatus: string) => {
      const { data, error } = await supabase.from("tasks").update({ status: newStatus }).eq("id", task.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("not-permitted");
    },
    onSuccess: invalidate,
    onError: () => toast.error("Failed to update task status"),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from("tasks").delete().eq("id", task.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("not-permitted");
    },
    onSuccess: () => {
      invalidate();
      toast.success("Task deleted");
    },
    onError: () => toast.error("Failed to delete task"),
  });

  const duplicateMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not signed in");
      const { error } = await supabase.from("tasks").insert({
        chapter_id: activeChapterId(),
        title: `${task.title} (Copy)`.slice(0, 200),
        description: task.description,
        status: "todo",
        priority: task.priority,
        assigned_to: canAssign ? task.assigned_to : null,
        committee: task.committee,
        due_date: task.due_date,
        created_by: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Task duplicated");
    },
    onError: () => toast.error("Failed to duplicate task"),
  });

  const currentStatus = task.status || "todo";
  const advanceStatus = () => {
    if (!canEdit || statusMutation.isPending) return;
    statusMutation.mutate(statusCycle[currentStatus] || "todo");
  };

  const priority = task.priority || "medium";
  const StatusIcon = currentStatus === "completed" ? CheckCircle2 : currentStatus === "in_progress" ? Clock : Circle;
  const nextLabel = statusLabels[statusCycle[currentStatus] || "todo"];

  return (
    <div
      role={canEdit ? "button" : undefined}
      tabIndex={canEdit ? 0 : undefined}
      aria-label={canEdit ? `${task.title}. Status ${statusLabels[currentStatus]}. Activate to mark ${nextLabel}.` : undefined}
      onClick={advanceStatus}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          advanceStatus();
        }
      }}
      className={cn(
        "glass-card rounded-xl p-4 transition-transform group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        canEdit && "hover:scale-[1.02] cursor-pointer",
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <Badge variant="outline" className={cn("text-xs capitalize", priorityColors[priority] || priorityColors.medium)}>
          {priority}
        </Badge>
        <div className="flex items-center gap-2">
          <StatusIcon
            aria-hidden="true"
            className={cn(
              "w-4 h-4",
              currentStatus === "completed"
                ? "text-green-500"
                : currentStatus === "in_progress"
                  ? "text-accent"
                  : "text-muted-foreground",
            )}
          />
          {(canEdit || canDelete || user) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${task.title}`}
                  className="h-7 w-7 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 transition-opacity"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                {canEdit && (
                  <CreateTaskDialog task={task}>
                    <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                      <Edit className="w-4 h-4 mr-2" aria-hidden="true" />
                      Edit
                    </DropdownMenuItem>
                  </CreateTaskDialog>
                )}
                <DropdownMenuItem onSelect={() => duplicateMutation.mutate()}>
                  <Copy className="w-4 h-4 mr-2" aria-hidden="true" />
                  Duplicate
                </DropdownMenuItem>
                {canDelete && (
                  <DropdownMenuItem
                    className="text-destructive"
                    onSelect={() => {
                      if (window.confirm(`Delete "${task.title}"? This cannot be undone.`)) deleteMutation.mutate();
                    }}
                  >
                    <Trash2 className="w-4 h-4 mr-2" aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <h4 className={cn("font-semibold mb-2", currentStatus === "completed" && "line-through text-muted-foreground")}>
        {task.title}
      </h4>
      {task.description && <p className="text-sm text-muted-foreground line-clamp-2 mb-4">{task.description}</p>}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Avatar className="w-6 h-6 border border-border">
            <AvatarFallback className="text-xs bg-primary text-primary-foreground">{task.committee?.[0] || "T"}</AvatarFallback>
          </Avatar>
          <span className="text-xs text-muted-foreground">{task.committee || "General"}</span>
        </div>
        {task.due_date && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Calendar className="w-3 h-3" aria-hidden="true" />
            {format(new Date(task.due_date), "MMM d")}
          </span>
        )}
      </div>
    </div>
  );
}
