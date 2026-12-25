import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { useCommittees } from "@/lib/committees";
import { useDirectory } from "@/lib/directory";
import { useCan } from "@/lib/permissions";
import { PRIORITY, isDone, taskError, useTaskActions, useTasks, type Task } from "@/lib/tasks";
import { toZonedInput, zoneLabel, zonedInputToIso } from "@/lib/time";

const selectClass = "h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";
interface Values { title: string; description: string; assigned_to: string; committee_id: string; due: string; priority: string; repeats: string; event_id: string; blocked_by: string }
export interface TaskDefaults { parent_id?: string; committee_id?: string | null; event_id?: string }

function TaskForm({ task, defaults = {}, onDone }: { task?: Task; defaults?: TaskDefaults; onDone: () => void }) {
  const { user, activeChapter, hasRole } = useAuth();
  const zone = activeChapter!.timezone;
  const { refresh } = useTaskActions();
  const { data: committees = [] } = useCommittees();
  const { data: people = [] } = useDirectory();
  const { data: tasks = [] } = useTasks();
  const managesAll = useCan("manage_tasks");
  const { data: events = [] } = useQuery({
    queryKey: ["task-events"],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("id, title").eq("chapter_id", activeChapterId()).eq("status", "scheduled")
        .gte("start_time", new Date(Date.now() - 7 * 86_400_000).toISOString()).order("start_time").limit(50);
      if (error) throw error;
      return data;
    },
  });
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Values>({
    defaultValues: {
      title: task?.title ?? "", description: task?.description ?? "", assigned_to: task?.assigned_to ?? "", committee_id: task?.committee_id ?? defaults.committee_id ?? "",
      due: task?.due_date ? toZonedInput(task.due_date, zone) : "", priority: task?.priority ?? "medium", repeats: task?.repeats ?? "", event_id: task?.event_id ?? defaults.event_id ?? "", blocked_by: task?.blocked_by ?? "",
    },
  });
  const parentId = task?.parent_id ?? defaults.parent_id;
  const committee = committees.find((c) => c.id === watch("committee_id"));
  const chairs = !!committee?.committee_members.some((m) => m.user_id === user!.id && m.is_chair);
  // The database applies the same rule.
  const assignable = people.filter((p) => p.key.startsWith("m:") && p.role !== "alumni" && (managesAll || hasRole("committee_chairman") || p.user_id === user!.id
    || p.user_id === task?.assigned_to || (chairs && committee!.committee_members.some((m) => m.user_id === p.user_id))));
  const due = watch("due");

  const save = handleSubmit(async (v) => {
    let due_date: string | null = null;
    try { due_date = v.due ? zonedInputToIso(v.due, zone) : null; } catch (e) { return void toast.error((e as Error).message); }
    const row = {
      title: v.title.trim(), description: v.description.trim() || null, assigned_to: v.assigned_to || null, committee_id: v.committee_id || null, due_date,
      priority: v.priority, repeats: v.repeats || null, event_id: v.event_id || null, blocked_by: v.blocked_by || null,
    };
    const { data, error } = task ? await supabase.from("tasks").update(row).eq("id", task.id).select("id")
      : await supabase.from("tasks").insert({ ...row, parent_id: parentId ?? null, chapter_id: activeChapterId(), created_by: user!.id }).select("id");
    if (error) return void toast.error(taskError(error));
    if (!data.length) return void toast.error("You don't have permission to change this task");
    await refresh();
    toast.success(task ? "Task saved" : "Task added");
    onDone();
  });
  const choice = (name: keyof Values, label: string, none: string, options: [string, string][]) => (
    <div className="space-y-1.5"><Label htmlFor={`task-${name}`}>{label}</Label>
      <select id={`task-${name}`} className={selectClass} {...register(name)}>{none && <option value="">{none}</option>}{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>
  );

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="task-title">Task</Label>
        <Input id="task-title" className="h-11" maxLength={200} aria-invalid={!!errors.title} aria-describedby={errors.title ? "task-title-error" : undefined} {...register("title", { validate: (x) => !!x.trim() || "Enter a name for the task" })} />
        {errors.title && <p id="task-title-error" role="alert" className="text-sm text-destructive">{errors.title.message}</p>}</div>
      <div className="space-y-1.5"><Label htmlFor="task-description">Details</Label><Textarea id="task-description" rows={3} maxLength={4000} {...register("description")} /></div>
      {committees.length > 0 && choice("committee_id", "Committee", "None", committees.map((c) => [c.id, c.name]))}
      {choice("assigned_to", "Assigned to", committee ? "Anyone on the committee" : "Nobody yet", assignable.map((p) => [p.user_id!, p.user_id === user!.id ? `${p.full_name} (you)` : p.full_name]))}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="task-due">Due ({zoneLabel(due ? new Date(`${due}Z`).toISOString() : new Date().toISOString(), zone)})</Label><Input id="task-due" type="datetime-local" className="h-11" {...register("due")} /></div>
        {choice("priority", "Priority", "", Object.entries(PRIORITY))}
        {!parentId && choice("repeats", "Repeats", "Never", [["weekly", "Every week"], ["monthly", "Every month"]])}
        {(events.length > 0 || task?.event_id) && choice("event_id", "Event", "None", events.map((e) => [e.id, e.title]))}
      </div>
      {tasks.some((t) => !isDone(t) && t.id !== task?.id) && choice("blocked_by", "Waits for", "Nothing", tasks.filter((t) => t.id !== task?.id && t.id !== parentId && (!isDone(t) || t.id === task?.blocked_by)).map((t) => [t.id, t.title]))}
      <Button type="submit" disabled={isSubmitting} className="h-11 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90">{isSubmitting ? "Saving…" : task ? "Save" : "Add task"}</Button>
    </form>
  );
}

/** Opens from its child, or is controlled by `onClose` when there is none. */
export function TaskDialog({ children, task, defaults, onClose }: { children?: ReactNode; task?: Task; defaults?: TaskDefaults; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const change = (next: boolean) => { setOpen(next); if (!next) onClose?.(); };
  return (
    <Dialog open={children ? open : true} onOpenChange={change}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="max-h-[100dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{task ? "Edit task" : defaults?.parent_id ? "New subtask" : "New task"}</DialogTitle><DialogDescription className="sr-only">Task details</DialogDescription></DialogHeader>
        <TaskForm task={task} defaults={defaults} onDone={() => change(false)} />
      </DialogContent>
    </Dialog>
  );
}
