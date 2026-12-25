import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Button } from "@/components/ui/button";
import { isDone, progressOf, type Task } from "@/lib/tasks";
import { cn } from "@/lib/utils";

interface Props { task: Task; all: Task[]; canAdd: (t: Task) => boolean }

/** A task and, opened in place, everything under it. */
function TaskNode({ task, all, canAdd, top }: Props & { top?: boolean }) {
  const [open, setOpen] = useState(false);
  const steps = all.filter((t) => t.parent_id === task.id);
  const { done, total } = progressOf(all, task.id);
  const adds = !isDone(task) && canAdd(task);
  const defaults = { parent_id: task.id, committee_id: task.committee_id, event_id: task.event_id ?? undefined };
  return (
    <>
      <div className="flex items-center">
        <div className="min-w-0 flex-1"><TaskItem task={task} all={all} partOf={top ? all.find((t) => t.id === task.parent_id)?.title : undefined} /></div>
        {steps.length > 0 ? (
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-expanded={open} aria-label={`Subtasks of ${task.title}`} onClick={() => setOpen((o) => !o)}>
            <ChevronDown className={cn("h-5 w-5 transition-transform duration-200", open && "rotate-180")} />
          </Button>
        ) : adds && (
          <TaskDialog defaults={defaults}><Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 text-muted-foreground" aria-label={`Add a subtask to ${task.title}`}><Plus className="h-5 w-5" /></Button></TaskDialog>
        )}
      </div>
      {total > 0 && (
        <div role="progressbar" aria-label={`${task.title}: subtasks done`} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="mx-3 mb-2 h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-accent transition-all duration-200" style={{ width: `${(100 * done) / total}%` }} />
        </div>
      )}
      {open && steps.length > 0 && (
        <ul className="mb-2 ml-5 border-l border-border pl-1">
          {steps.map((t) => <li key={t.id}><TaskNode task={t} all={all} canAdd={canAdd} /></li>)}
          {adds && <li><TaskDialog defaults={defaults}><Button variant="ghost" className="h-11 px-3 text-muted-foreground"><Plus className="mr-2 h-4 w-4" />Add subtask</Button></TaskDialog></li>}
        </ul>
      )}
    </>
  );
}

export const TaskCard = (props: Props) => <div className="rounded-xl border border-border bg-card"><TaskNode {...props} top /></div>;
