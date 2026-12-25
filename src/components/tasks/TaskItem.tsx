import { CheckCircle2, Circle, Clock, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useCommittees } from "@/lib/committees";
import { personById, useDirectory } from "@/lib/directory";
import { isDone, isOverdue, progressOf, useTaskActions, type Task } from "@/lib/tasks";
import { formatIn } from "@/lib/time";
import { cn } from "@/lib/utils";

/** One task in a list. The circle finishes or reopens it; the rest opens it. */
export function TaskItem({ task, all, partOf }: { task: Task; all: Task[]; partOf?: string }) {
  const { user, activeChapter } = useAuth();
  const { update } = useTaskActions();
  const { data: people = [] } = useDirectory();
  const { data: committees = [] } = useCommittees();
  const { done, total } = progressOf(all, task.id);
  const waiting = !isDone(task) && all.find((t) => t.id === task.blocked_by && !isDone(t));
  const Icon = isDone(task) ? CheckCircle2 : waiting ? Lock : task.status === "in_progress" ? Clock : Circle;
  const owner = task.assigned_to === user?.id ? "You" : personById(people, task.assigned_to)?.full_name;
  const detail = [owner ?? committees.find((c) => c.id === task.committee_id)?.name ?? "Unassigned", task.status === "in_progress" ? "In progress" : null, total ? `${done} of ${total} done` : null, waiting ? `Waits for ${waiting.title}` : null, partOf && `Part of ${partOf}`].filter(Boolean).join(" · ");

  return (
    <div className="flex min-h-16 items-center gap-1">
      <button type="button" disabled={update.isPending} aria-label={isDone(task) ? `Reopen ${task.title}` : `Finish ${task.title}`}
        onClick={() => update.mutate({ id: task.id, status: isDone(task) ? "todo" : "completed" })}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-brand hover:bg-muted">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </button>
      <Link to={`/tasks/${task.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-2 transition-colors hover:bg-muted/50">
        <span className="min-w-0 flex-1">
          <span className={cn("line-clamp-2 font-semibold", isDone(task) && "text-muted-foreground line-through")}>{task.title}</span>
          <span className="block truncate text-sm text-muted-foreground">{detail}</span>
        </span>
        <span className="shrink-0 text-right text-sm">
          {task.due_date && !isDone(task) && <span className={cn("block text-muted-foreground", isOverdue(task) && "font-medium text-destructive")}>{isOverdue(task) ? "Overdue" : formatIn(task.due_date, activeChapter!.timezone, { month: "short", day: "numeric" })}</span>}
          {task.priority === "high" && !isDone(task) && <span className="block font-medium text-brand">High</span>}
        </span>
      </Link>
    </div>
  );
}
