import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";

export type Task = Tables<"tasks">;
export const TASK_STATUS = { todo: "To do", in_progress: "In progress", completed: "Done" } as const;
export type TaskStatus = keyof typeof TASK_STATUS;
export const PRIORITY = { high: "High", medium: "Medium", low: "Low" } as const;
export const TASK_VIEWS = { mine: "My tasks", committee: "My committees", created: "Created by me", all: "All open", done: "Done" } as const;
export type TaskView = keyof typeof TASK_VIEWS;
export const TASK_GROUPS = { due: "Due date", person: "Person", committee: "Committee", status: "Status" } as const;
export type TaskGroup = keyof typeof TASK_GROUPS;

export const isDone = (t: Pick<Task, "status">) => t.status === "completed";
export const isOverdue = (t: Pick<Task, "status" | "due_date">, now = Date.now()) => !isDone(t) && !!t.due_date && Date.parse(t.due_date) < now;

export function useTasks() {
  const { activeChapter } = useAuth();
  return useQuery({
    queryKey: ["tasks", activeChapter?.id],
    enabled: !!activeChapter,
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select("*").eq("chapter_id", activeChapterId()).order("due_date", { ascending: true, nullsFirst: false }).limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

/** Finished and total steps under a task, counting only the lowest ones. */
export function progressOf(tasks: Task[], id: string): { done: number; total: number } {
  const count = (parent: string): { done: number; total: number } =>
    tasks.filter((t) => t.parent_id === parent).reduce((sum, t) => {
      const below = count(t.id);
      const own = below.total ? below : { done: isDone(t) ? 1 : 0, total: 1 };
      return { done: sum.done + own.done, total: sum.total + own.total };
    }, { done: 0, total: 0 });
  return count(id);
}

export function tasksInView(tasks: Task[], view: TaskView, me: string, myCommittees: string[], now = Date.now()): Task[] {
  const test: Record<TaskView, (t: Task) => boolean> = {
    mine: (t) => !isDone(t) && t.assigned_to === me,
    committee: (t) => !isDone(t) && !!t.committee_id && myCommittees.includes(t.committee_id),
    created: (t) => !isDone(t) && t.created_by === me,
    // Subtasks are reached through the task above them, unless they are late.
    all: (t) => !isDone(t) && (!t.parent_id || isOverdue(t, now)),
    done: (t) => isDone(t) && !t.parent_id,
  };
  const found = tasks.filter(test[view]);
  return view === "done" ? found.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "")) : found;
}

/** Open tasks under the headings that say how soon they are due. */
export function tasksByDue(tasks: Task[], now = Date.now()): { heading: string; tasks: Task[] }[] {
  const week = now + 7 * 86_400_000;
  const at = (t: Task) => (t.due_date ? Date.parse(t.due_date) : null);
  const groups: [string, (due: number | null) => boolean][] = [
    ["Overdue", (d) => d !== null && d < now], ["Next 7 days", (d) => d !== null && d >= now && d <= week], ["Later", (d) => d !== null && d > week], ["No due date", (d) => d === null],
  ];
  return groups.map(([heading, test]) => ({ heading, tasks: tasks.filter((t) => test(at(t))) })).filter((g) => g.tasks.length > 0);
}

/** Tasks under the names `nameOf` gives: "You" first, those without a name last under `none`. */
export function groupTasks(tasks: Task[], nameOf: (t: Task) => string | undefined, none: string): { heading: string; tasks: Task[] }[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) { const name = nameOf(t) ?? none; groups.set(name, [...(groups.get(name) ?? []), t]); }
  const rank = (name: string) => (name === "You" ? 0 : name === none ? 2 : 1);
  return [...groups].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b)).map(([heading, list]) => ({ heading, tasks: list }));
}

/** The database explains a refusal in plain words for these codes. */
export const taskError = (error: { code?: string; message: string }) =>
  error.code === "55000" || error.code === "22023" || (error.code === "42501" && !/row-level security/.test(error.message)) ? error.message : "Could not save the task";

export function useTaskActions() {
  const queryClient = useQueryClient();
  const refresh = () => Promise.all([["tasks"], ["task-activity"], ["my-open-task-count"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const update = useMutation({
    mutationFn: async ({ id, ...row }: TablesUpdate<"tasks"> & { id: string }) => {
      const { data, error } = await supabase.from("tasks").update(row).eq("id", id).select("id");
      if (error) throw new Error(taskError(error));
      if (!data.length) throw new Error("You don't have permission to change this task");
    },
    onError: (e) => toast.error(e.message),
    onSettled: refresh,
  });
  return { refresh, update };
}
