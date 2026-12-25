import { TaskItem } from "@/components/tasks/TaskItem";
import { useAuth } from "@/contexts/AuthContext";
import { tasksInView, useTasks } from "@/lib/tasks";
import { MyRequirements } from "./MyRequirements";
import { HomeList } from "./HomeSection";

export function TaskList() {
  const { user } = useAuth();
  const { data: tasks, isLoading, isError, refetch } = useTasks();
  return (
    <div className="space-y-2">
    <MyRequirements />
    <HomeList items={tasks && tasksInView(tasks, "mine", user!.id, []).slice(0, 4)} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No open tasks">
      {(t) => <TaskItem task={t} all={tasks ?? []} />}
    </HomeList>
    </div>
  );
}
