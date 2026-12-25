import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { TaskCard } from "@/components/tasks/TaskCard";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { Button } from "@/components/ui/button";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useCommittees } from "@/lib/committees";
import { personById, useDirectory } from "@/lib/directory";
import { useCan } from "@/lib/permissions";
import { TASK_GROUPS, TASK_STATUS, TASK_VIEWS, groupTasks, isDone, tasksByDue, tasksInView, useTasks, type Task, type TaskGroup, type TaskStatus, type TaskView } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const EMPTY: Record<TaskView, string> = {
  mine: "Nothing assigned to you", committee: "No committee tasks", created: "You have not created any open tasks", all: "No open tasks", done: "Nothing finished yet",
};

const Tasks = () => {
  const { user } = useAuth();
  const me = user!.id;
  const managesAll = useCan("manage_tasks");
  const [params, setParams] = useSearchParams();
  // Leaders start with the chapter's work, everyone else with their own.
  const home: TaskView = managesAll ? "all" : "mine";
  const view = (params.get("view") ?? "") in TASK_VIEWS ? (params.get("view") as TaskView) : home;
  const by = (params.get("by") ?? "") in TASK_GROUPS ? (params.get("by") as TaskGroup) : "due";
  const [search, setSearch] = useState("");
  const { data: tasks, isLoading, isError, refetch } = useTasks();
  const { data: committees = [] } = useCommittees();
  const { data: people = [] } = useDirectory();
  const mine = committees.filter((c) => c.committee_members.some((m) => m.user_id === me)).map((c) => c.id);
  const chaired = committees.filter((c) => c.committee_members.some((m) => m.user_id === me && m.is_chair)).map((c) => c.id);

  const term = search.trim().toLowerCase();
  // Searching looks at every task. So does sorting work by who has it, where a delegated step counts as much as the task above it.
  const shown = !tasks ? [] : term ? tasks.filter((t) => `${t.title} ${t.description ?? ""}`.toLowerCase().includes(term))
    : view === "all" && (by === "person" || by === "committee") ? tasks.filter((t) => !isDone(t)) : tasksInView(tasks, view, me, mine);
  const open = shown.filter((t) => !isDone(t));
  const finished = shown.filter(isDone);
  const sections = [
    ...(by === "due" ? tasksByDue(open) : groupTasks(open, {
      person: (t: Task) => (t.assigned_to === me ? "You" : personById(people, t.assigned_to)?.full_name),
      committee: (t: Task) => committees.find((c) => c.id === t.committee_id)?.name,
      status: (t: Task) => TASK_STATUS[t.status as TaskStatus],
    }[by], { person: "Unassigned", committee: "No committee", status: "To do" }[by])),
    ...(finished.length ? [{ heading: "Done", tasks: finished }] : []),
  ];
  // Only decides whether to offer it; the database checks every insert.
  const canAdd = (t: Task) => managesAll || t.created_by === me || t.assigned_to === me
    || (!!t.committee_id && (chaired.includes(t.committee_id) || (!t.assigned_to && mine.includes(t.committee_id))));

  const set = (key: string, value: string, normal: string) => {
    setSearch("");
    setParams((p) => { if (value === normal) p.delete(key); else p.set(key, value); return p; }, { replace: true });
  };
  const views = [home, ...(Object.keys(TASK_VIEWS) as TaskView[]).filter((v) => v !== home && (v !== "committee" || mine.length > 0))];

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Tasks</h1>
          <TaskDialog><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />New</Button></TaskDialog>
        </div>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" aria-label="Search tasks" placeholder="Search tasks" className="h-11 pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <FilterMenu className="max-w-[50%]" sections={[
            { label: "Show", value: view, onChange: (v) => set("view", v, home), options: views.map((v) => [v, TASK_VIEWS[v]]) },
            { label: "Group by", value: by, onChange: (v) => set("by", v, "due"), options: Object.entries(TASK_GROUPS) },
          ]} />
        </div>
        {sections.length ? sections.map((g) => (
          <section key={g.heading} className="space-y-2">
            <h2 className={cn("flex items-baseline justify-between pt-2 text-base font-semibold", by === "due" && g.heading === "Overdue" && "text-destructive")}>
              {g.heading}<span className="text-sm font-medium tabular-nums text-muted-foreground">{g.tasks.length}</span>
            </h2>
            <ul className="space-y-2">{g.tasks.map((t) => <li key={t.id}><TaskCard task={t} all={tasks!} canAdd={canAdd} /></li>)}</ul>
          </section>
        )) : <HomeList items={tasks && []} isLoading={isLoading} isError={isError} onRetry={refetch} empty={term ? "No matches" : EMPTY[view]}>{() => null}</HomeList>}
      </div>
    </AppLayout>
  );
};

export default Tasks;
