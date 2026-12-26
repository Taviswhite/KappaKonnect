import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Flag, Pencil, Plus, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { ReportDialog } from "@/components/safety/ReportDialog";
import { TaskDialog } from "@/components/tasks/TaskDialog";
import { TaskFiles } from "@/components/tasks/TaskFiles";
import { TaskItem } from "@/components/tasks/TaskItem";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useCommittees } from "@/lib/committees";
import { personById, useDirectory } from "@/lib/directory";
import { PRIORITY, TASK_STATUS, isDone, isOverdue, progressOf, useTaskActions, useTasks, type Task, type TaskStatus } from "@/lib/tasks";
import { formatIn, zoneLabel } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Mirrors manages_task and works_on_task, which decide in the end. */
function useAccess(task: Task | undefined) {
  const { data } = useQuery({
    queryKey: ["task-access", task?.id, task?.assigned_to, task?.committee_id],
    enabled: !!task,
    queryFn: async () => {
      const [manages, works] = await Promise.all([supabase.rpc("manages_task", { _task_id: task!.id }), supabase.rpc("works_on_task", { _task_id: task!.id })]);
      if (manages.error ?? works.error) throw manages.error ?? works.error;
      return { manages: !!manages.data, works: !!works.data };
    },
  });
  return data ?? { manages: false, works: false };
}

function Activity({ task, canManage }: { task: Task; canManage: boolean }) {
  const { user, activeChapter } = useAuth();
  const { refresh } = useTaskActions();
  const { data: people = [] } = useDirectory();
  const [text, setText] = useState("");
  const name = (id: string | null) => personById(people, id)?.full_name ?? "Someone";
  const { data = [] } = useQuery({
    queryKey: ["task-activity", task.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("task_activity").select("*").eq("task_id", task.id).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
  });
  const remove = async (id: number) => {
    const { data: gone, error } = await supabase.from("task_activity").delete().eq("id", id).select("id");
    if (error || !gone.length) return void toast.error("Could not delete the comment");
    await refresh();
  };
  const describe = (a: (typeof data)[number]) => ({
    created: "created this", status: `marked it ${TASK_STATUS[a.detail as TaskStatus]?.toLowerCase()}`, assigned: a.detail ? `assigned it to ${name(a.detail)}` : "unassigned it",
    edited: `changed the ${a.detail}`, file: `added ${a.detail}`, comment: "",
  })[a.kind];
  const comment = async () => {
    const { error } = await supabase.from("task_activity").insert({ task_id: task.id, actor: user!.id, kind: "comment", detail: text.trim() });
    if (error) return void toast.error("Could not add your comment");
    setText("");
    await refresh();
  };
  return (
    <section>
      <h2 className="flex min-h-11 items-center text-base font-semibold">Activity</h2>
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void comment(); }}>
        <Textarea aria-label="Comment" placeholder="Add a comment" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        {text.trim() && <Button type="submit" className="h-11">Comment</Button>}
      </form>
      <ul className="divide-y divide-border">
        {data.map((a) => (
          <li key={a.id} className="py-3 text-sm">
            <p className="text-muted-foreground"><span className="font-medium text-foreground">{name(a.actor)}</span> {describe(a)} · {formatIn(a.created_at, activeChapter!.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
            {a.kind === "comment" && (
              <div className="flex items-start gap-1">
                <p className="mt-1 min-w-0 flex-1 whitespace-pre-line break-words text-base">{a.detail}</p>
                {a.actor && a.actor !== user?.id && <ReportDialog kind="comment" target={String(a.id)}><Button variant="ghost" size="icon" className="-my-1 h-11 w-11 text-muted-foreground" aria-label="Report comment"><Flag className="h-4 w-4" /></Button></ReportDialog>}
                {(canManage || a.actor === user?.id) && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="-my-1 h-11 w-11 text-muted-foreground" aria-label="Delete comment"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader><AlertDialogTitle>Delete this comment?</AlertDialogTitle><AlertDialogDescription>This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                      <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => remove(a.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const TaskDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, activeChapter } = useAuth();
  const { data: tasks, isLoading } = useTasks();
  const { data: people = [] } = useDirectory();
  const { data: committees = [] } = useCommittees();
  const { update, refresh } = useTaskActions();
  const task = tasks?.find((t) => t.id === id);
  const access = useAccess(task);
  const { data: event } = useQuery({
    queryKey: ["task-event", task?.event_id],
    enabled: !!task?.event_id,
    queryFn: async () => (await supabase.from("events").select("id, title").eq("id", task!.event_id!).maybeSingle()).data,
  });
  if (!task) return <AppLayout><div className="mx-auto max-w-3xl">{isLoading ? <div className="h-64 animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" /> : <><p className="py-6 text-lg font-semibold">Task not found</p><Button variant="outline" className="h-11" asChild><Link to="/tasks">All tasks</Link></Button></>}</div></AppLayout>;

  const zone = activeChapter!.timezone;
  const parent = tasks!.find((t) => t.id === task.parent_id);
  const waiting = tasks!.find((t) => t.id === task.blocked_by && !isDone(t));
  const subtasks = tasks!.filter((t) => t.parent_id === task.id);
  const { done, total } = progressOf(tasks!, task.id);
  const facts = ([
    ["Assigned to", personById(people, task.assigned_to)?.full_name ?? "Nobody yet"],
    ["Committee", committees.find((c) => c.id === task.committee_id)?.name],
    ["Due", task.due_date && `${formatIn(task.due_date, zone, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ${zoneLabel(task.due_date, zone)}`],
    ["Priority", PRIORITY[task.priority as keyof typeof PRIORITY]],
    ["Repeats", task.repeats === "weekly" ? "Every week" : task.repeats === "monthly" ? "Every month" : null],
  ] as [string, string | null | undefined][]).filter(([, v]) => v);
  const remove = async () => {
    const { data, error } = await supabase.from("tasks").delete().eq("id", task.id).select("id");
    if (error || !data.length) return void toast.error("Could not delete the task");
    navigate(parent ? `/tasks/${parent.id}` : "/tasks", { replace: true });
    await refresh();
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <Button variant="ghost" className="-ml-3 h-11 min-w-0" asChild><Link to={parent ? `/tasks/${parent.id}` : "/tasks"}><ArrowLeft className="mr-2 h-5 w-5 shrink-0" /><span className="truncate">{parent?.title ?? "Tasks"}</span></Link></Button>
          {access.manages && <TaskDialog task={task}><Button variant="outline" className="h-11"><Pencil className="mr-2 h-4 w-4" />Edit</Button></TaskDialog>}
        </div>
        <div className="space-y-2">
          <h1 className="page-title">{task.title}</h1>
          {isOverdue(task) && <p className="font-medium text-destructive">Overdue</p>}
          {waiting && <p className="text-muted-foreground">Waits for <Link to={`/tasks/${waiting.id}`} className="font-medium underline underline-offset-4">{waiting.title}</Link></p>}
          {task.description && <p className="whitespace-pre-line break-words">{task.description}</p>}
        </div>
        {access.works && (
          <div role="group" aria-label="Status" className="grid grid-cols-3 gap-2">
            {(Object.keys(TASK_STATUS) as TaskStatus[]).map((s) => (
              <Button key={s} variant="outline" aria-pressed={task.status === s} disabled={update.isPending} className={cn("h-11", task.status === s && "border-crimson bg-crimson text-crimson-foreground hover:bg-crimson/90 hover:text-crimson-foreground")}
                onClick={() => task.status !== s && update.mutate({ id: task.id, status: s })}>{TASK_STATUS[s]}</Button>
            ))}
          </div>
        )}
        {!task.assigned_to && access.works && !isDone(task) && <Button variant="outline" className="h-11 w-full" disabled={update.isPending} onClick={() => update.mutate({ id: task.id, assigned_to: user!.id })}>Take this task</Button>}
        <dl className="divide-y divide-border border-y border-border">
          {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>)}
          {event && <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">Event</dt><dd className="text-right"><Link to={`/events/${event.id}`} className="underline underline-offset-4">{event.title}</Link></dd></div>}
        </dl>
        {(subtasks.length > 0 || access.works) && (
          <section>
            <div className="flex min-h-11 items-center justify-between"><h2 className="text-base font-semibold">Subtasks{total > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{done} of {total} done</span>}</h2>
              {access.works && !isDone(task) && <TaskDialog defaults={{ parent_id: task.id, committee_id: task.committee_id, event_id: task.event_id ?? undefined }}><Button variant="ghost" className="-mr-3 h-11 px-3"><Plus className="mr-1 h-4 w-4" />Add</Button></TaskDialog>}</div>
            {total > 0 && <div role="progressbar" aria-label="Subtasks done" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="mb-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent transition-all duration-200" style={{ width: `${(100 * done) / total}%` }} /></div>}
            <ul className="divide-y divide-border">{subtasks.map((t) => <li key={t.id}><TaskItem task={t} all={tasks!} /></li>)}</ul>
          </section>
        )}
        <TaskFiles task={task} canAdd={access.works} canManage={access.manages} />
        <Activity task={task} canManage={access.manages} />
        {access.manages && (
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline" className="h-11 w-full text-destructive">Delete task</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Delete this task?</AlertDialogTitle><AlertDialogDescription>{subtasks.length ? "Its subtasks, comments and history are deleted too." : "Its comments and history are deleted too."} This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </AppLayout>
  );
};

export default TaskDetail;
