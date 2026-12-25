import { Plus } from "lucide-react";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Button } from "@/components/ui/button";
import { useCan } from "@/lib/permissions";
import { useTasks } from "@/lib/tasks";

/** The work behind an event. Hidden from people without tasks, and when there is none. */
export function EventTasks({ eventId, canAdd }: { eventId: string; canAdd: boolean }) {
  const usesTasks = useCan("use_tasks");
  const { data: all = [] } = useTasks();
  const tasks = all.filter((t) => t.event_id === eventId && !all.some((p) => p.id === t.parent_id && p.event_id === eventId));
  if (!usesTasks || (!tasks.length && !canAdd)) return null;
  return (
    <section>
      <div className="flex min-h-11 items-center justify-between"><h2 className="text-base font-semibold">Tasks</h2>
        {canAdd && <TaskDialog defaults={{ event_id: eventId }}><Button variant="ghost" className="-mr-3 h-11 px-3"><Plus className="mr-1 h-4 w-4" />Add</Button></TaskDialog>}</div>
      <ul className="divide-y divide-border">{tasks.map((t) => <li key={t.id}><TaskItem task={t} all={all} /></li>)}</ul>
    </section>
  );
}
