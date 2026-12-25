import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Button } from "@/components/ui/button";
import { FilterMenu } from "@/components/ui/filter-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useCommittees } from "@/lib/committees";
import { TASK_VIEWS, isDone, tasksByDue, tasksInView, useTasks, type TaskView } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const EMPTY: Record<TaskView, string> = {
  mine: "Nothing assigned to you", committee: "No committee tasks", created: "You have not created any open tasks", all: "No open tasks", done: "Nothing finished yet",
};

const Tasks = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") ?? "") in TASK_VIEWS ? (params.get("view") as TaskView) : "mine";
  const [search, setSearch] = useState("");
  const { data: tasks, isLoading, isError, refetch } = useTasks();
  const { data: committees = [] } = useCommittees();
  const mine = committees.filter((c) => c.committee_members.some((m) => m.user_id === user?.id)).map((c) => c.id);
  const term = search.trim().toLowerCase();
  // Searching looks at every task, whatever the filter.
  const shown = term ? (tasks ?? []).filter((t) => `${t.title} ${t.description ?? ""}`.toLowerCase().includes(term)) : tasksInView(tasks ?? [], view, user!.id, mine);
  const finished = shown.filter(isDone);
  const sections = tasks && [...tasksByDue(shown.filter((t) => !isDone(t))), ...(finished.length ? [{ heading: "Done", tasks: finished }] : [])];
  const views = (Object.keys(TASK_VIEWS) as TaskView[]).filter((v) => v !== "committee" || mine.length > 0);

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
        <FilterMenu className="max-w-[50%]" sections={[{ label: "Show", value: view, onChange: (v) => { setSearch(""); setParams(v === "mine" ? {} : { view: v }, { replace: true }); }, options: views.map((v) => [v, TASK_VIEWS[v]]) }]} />
        </div>
        {sections?.length ? sections.map((g) => (
          <section key={g.heading}>
            <h2 className={cn("flex items-baseline justify-between border-b-2 border-crimson py-2 text-base font-semibold", g.heading === "Overdue" && "text-destructive")}>
              {g.heading}<span className="text-sm font-medium tabular-nums text-muted-foreground">{g.tasks.length}</span>
            </h2>
            <ul className="divide-y divide-border">{g.tasks.map((t) => <li key={t.id}><TaskItem task={t} all={tasks!} /></li>)}</ul>
          </section>
        )) : <HomeList items={tasks && []} isLoading={isLoading} isError={isError} onRetry={refetch} empty={term ? "No matches" : EMPTY[view]}>{() => null}</HomeList>}
      </div>
    </AppLayout>
  );
};

export default Tasks;
