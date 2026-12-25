import { activeChapterId } from "@/lib/active-chapter";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ListTodo, Pencil } from "lucide-react";
import { formatCrossingDisplay } from "@/lib/utils";
import { useMemberDirectory } from "@/hooks/use-member-directory";
import { deviceTimeZone, zonedInputToIso } from "@/lib/time";

type TaskRow = Database["public"]["Tables"]["tasks"]["Row"];

const UNASSIGNED = "unassigned";

const taskSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200, "Title must be 200 characters or fewer"),
  description: z.string().max(4000, "Description must be 4000 characters or fewer").optional(),
  priority: z.enum(["low", "medium", "high"]),
  due_date: z
    .string()
    .optional()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Enter a valid date"),
  committee: z.string().max(100, "Committee must be 100 characters or fewer").optional(),
  assigned_to: z.string().optional(),
});

type TaskFormData = z.infer<typeof taskSchema>;

interface TaskFormDialogProps {
  children: React.ReactNode;
  /** When provided the dialog edits this task instead of creating one. */
  task?: TaskRow;
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const TASK_QUERY_KEYS = ["all-tasks", "open-tasks-count", "my-tasks", "admin-all-tasks", "admin-recent-tasks"];

export function CreateTaskDialog({ children, task }: TaskFormDialogProps) {
  const isEdit = !!task;
  const [open, setOpen] = useState(false);
  const { user, hasRole } = useAuth();
  const queryClient = useQueryClient();

  // Mirrors the check_task_assignment_permission trigger.
  const canAssignTasks = hasRole("admin") || hasRole("e_board") || hasRole("committee_chairman");

  const { data: members = [], isLoading: membersLoading } = useMemberDirectory({ enabled: open && canAssignTasks });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setValue,
    watch,
    reset,
  } = useForm<TaskFormData>({
    resolver: zodResolver(taskSchema),
    defaultValues: { priority: "medium" },
  });

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      reset(
        task
          ? {
              title: task.title,
              description: task.description ?? "",
              priority: (task.priority as TaskFormData["priority"]) || "medium",
              due_date: toLocalInputValue(task.due_date),
              committee: task.committee ?? "",
              assigned_to: task.assigned_to ?? UNASSIGNED,
            }
          : { title: "", description: "", priority: "medium", due_date: "", committee: "", assigned_to: UNASSIGNED },
      );
    }
  };

  const onSubmit = async (data: TaskFormData) => {
    if (!user) {
      toast.error("You must be logged in to manage tasks");
      return;
    }

    const requestedAssignee = data.assigned_to && data.assigned_to !== UNASSIGNED ? data.assigned_to : null;
    const fields = {
      title: data.title.trim(),
      description: data.description?.trim() || null,
      priority: data.priority,
      due_date: data.due_date ? zonedInputToIso(data.due_date, deviceTimeZone()) : null,
      committee: data.committee?.trim() || null,
    };

    let error: { code?: string; message: string } | null;
    if (isEdit && task) {
      const update: Database["public"]["Tables"]["tasks"]["Update"] = { ...fields };
      // Only send assignment when the user is allowed to change it.
      if (canAssignTasks) update.assigned_to = requestedAssignee;
      const res = await supabase.from("tasks").update(update).eq("id", task.id).select("id");
      error = res.error;
      if (!error && (res.data ?? []).length === 0) {
        toast.error("You don't have permission to edit this task.");
        return;
      }
    } else {
      const res = await supabase.from("tasks").insert({
        ...fields,
        chapter_id: activeChapterId(),
        assigned_to: canAssignTasks ? requestedAssignee : null,
        created_by: user.id,
        status: "todo",
      });
      error = res.error;
    }

    if (error) {
      console.error("Task save failed:", error.message);
      toast.error(
        /assign tasks/i.test(error.message)
          ? "Only E-Board, admins, and committee chairmen can assign tasks."
          : error.code === "42501"
            ? "You don't have permission to do that."
            : "Failed to save the task. Please try again.",
      );
      return;
    }

    toast.success(isEdit ? "Task updated" : "Task created");
    for (const key of TASK_QUERY_KEYS) queryClient.invalidateQueries({ queryKey: [key] });
    setOpen(false);
  };

  const assigned = watch("assigned_to") || UNASSIGNED;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isEdit ? <Pencil className="w-5 h-5" aria-hidden="true" /> : <ListTodo className="w-5 h-5" aria-hidden="true" />}
            {isEdit ? "Edit Task" : "Create New Task"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="task_title">Task Title *</Label>
            <Input
              id="task_title"
              {...register("title")}
              placeholder="Complete budget report"
              maxLength={200}
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? "task_title_error" : undefined}
              className={errors.title ? "border-destructive" : ""}
            />
            {errors.title && (
              <p id="task_title_error" className="text-sm text-destructive">
                {errors.title.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="task_description">Description</Label>
            <Textarea id="task_description" {...register("description")} placeholder="Task details..." rows={3} maxLength={4000} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="task_priority">Priority *</Label>
              <Select value={watch("priority")} onValueChange={(value) => setValue("priority", value as TaskFormData["priority"])}>
                <SelectTrigger id="task_priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="task_due">Due Date</Label>
              <Input id="task_due" type="datetime-local" {...register("due_date")} aria-invalid={!!errors.due_date} />
              {errors.due_date && <p className="text-sm text-destructive">{errors.due_date.message}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="task_committee">Committee</Label>
            <Input id="task_committee" {...register("committee")} placeholder="Social Committee" maxLength={100} />
          </div>

          {canAssignTasks ? (
            <div className="space-y-2">
              <Label htmlFor="task_assignee">Assign To (Optional)</Label>
              <Select value={assigned} onValueChange={(value) => setValue("assigned_to", value)}>
                <SelectTrigger id="task_assignee">
                  <SelectValue placeholder={membersLoading ? "Loading members..." : "Select member (optional)"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                  {members.map((member) => {
                    const crossing = formatCrossingDisplay({
                      crossing_year: member.crossing_year,
                      chapter: member.chapter,
                      line_order: member.line_order,
                    });
                    return (
                      <SelectItem key={member.user_id} value={member.user_id}>
                        {crossing ? `${member.full_name} (${crossing})` : member.full_name}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-secondary/50 border border-border text-sm text-muted-foreground">
              {isEdit
                ? "Only E-Board, admins, and committee chairmen can change who a task is assigned to."
                : "This task will be unassigned. Only E-Board, admins, and committee chairmen can assign tasks to members."}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="hero" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : isEdit ? "Save Changes" : "Create Task"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
