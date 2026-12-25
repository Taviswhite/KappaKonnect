import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { TaskItem } from "@/components/tasks/TaskItem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useCommittees } from "@/lib/committees";
import { TASK_VIEWS, tasksInView, useTasks, type TaskView } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const EMPTY: Record<TaskView, string> = {
  mine: "Nothing assigned to you", overdue: "Nothing overdue", upcoming: "Nothing due this week", committee: "No committee tasks", created: "You have not created any open tasks", all: "No open tasks", done: "Nothing finished yet",
};

const Tasks = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = (params.get("view") ?? "") in TASK_VIEWS ? (params.get("view") as TaskView) : "mine";
  const [search, setSearch] = useState("");
  const { data: tasks, isLoading, isError, refetch } = useTasks();
  const { data: committees = [] } = useCommittees();
  const mine = committees.filter((c) => c.committee_members.some((m) => m.user_id === user?.id)).map((c) => c.id);
  const count = (v: TaskView) => tasksInView(tasks ?? [], v, user!.id, mine).length;
  const term = search.trim().toLowerCase();
  // Searching looks at every task, whatever the tab.
  const shown = term ? (tasks ?? []).filter((t) => `${t.title} ${t.description ?? ""}`.toLowerCase().includes(term)) : tasksInView(tasks ?? [], view, user!.id, mine);
  const views = (Object.keys(TASK_VIEWS) as TaskView[]).filter((v) => v !== "committee" || mine.length > 0);

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">Tasks</h1>
          <TaskDialog><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />New</Button></TaskDialog>
        </div>
        <nav aria-label="Tasks shown" className="-mx-3 flex gap-5 overflow-x-auto border-b border-border px-3 [scrollbar-width:none]">
          {views.map((v) => {
            const n = v === "mine" || v === "overdue" ? count(v) : 0;
            return (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => { setSearch(""); setParams(v === "mine" ? {} : { view: v }, { replace: true }); }}
                className={cn("min-h-11 shrink-0 whitespace-nowrap border-b-2 text-sm font-medium transition-colors", view === v ? "border-crimson text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                {TASK_VIEWS[v]}{n > 0 && <span className="ml-1.5 tabular-nums text-gold">{n}</span>}
              </button>
            );
          })}
        </nav>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" aria-label="Search tasks" placeholder="Search tasks" className="h-11 pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <HomeList items={tasks && shown} isLoading={isLoading} isError={isError} onRetry={refetch} empty={term ? "No matches" : EMPTY[view]}>
          {(t) => <TaskItem task={t} all={tasks ?? []} />}
        </HomeList>
      </div>
    </AppLayout>
  );
};

export default Tasks;
