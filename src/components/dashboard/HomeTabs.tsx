import { useState } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { AnnouncementDialog } from "@/components/announcements/AnnouncementDialog";
import { HomeAnnouncements } from "@/components/dashboard/HomeAnnouncements";
import { TaskList } from "@/components/dashboard/TaskList";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DashboardSectionKey } from "@/lib/dashboard-preferences";
import { useNavigation } from "@/lib/navigation";
import { useCan } from "@/lib/permissions";

const TABS = {
  announcements: { label: "Announcements", Content: HomeAnnouncements },
  taskList: { label: "My tasks", Content: TaskList },
};

/** Announcements and tasks in one place, in the order chosen in Settings. */
export function HomeTabs({ shown }: { shown: DashboardSectionKey[] }) {
  const canPost = useCan("manage_announcements");
  const openTasks = useNavigation().find((i) => i.path === "/tasks")?.badge ?? 0;
  const [params] = useSearchParams();
  const [chosen, setChosen] = useState<DashboardSectionKey | null>(null);
  if (!shown.length) return null;
  // A notification about an objective opens the tasks side.
  const wanted = chosen ?? (params.get("tab") === "tasks" ? "taskList" : null);
  const active = wanted && shown.includes(wanted) ? wanted : shown[0];

  return (
    <Tabs value={active} onValueChange={(v) => setChosen(v as DashboardSectionKey)}>
      <TabsList className="h-12 rounded-full p-1">
        {shown.map((key) => (
          <TabsTrigger key={key} value={key} className="h-10 flex-1 rounded-full">
            {TABS[key].label}{" "}
            {key === "taskList" && openTasks > 0 && (
              <span className="ml-2 min-w-[20px] rounded-full bg-accent px-1.5 text-xs font-semibold leading-5 text-accent-foreground">{openTasks}{" "}<span className="sr-only">open</span></span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      {shown.map((key) => {
        const { Content } = TABS[key];
        return (
          <TabsContent key={key} value={key} className="data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:slide-in-from-bottom-1 data-[state=active]:duration-200">
            {key === "announcements" && canPost && <AnnouncementDialog><Button variant="secondary" className="mb-1 w-full"><Plus />New announcement</Button></AnnouncementDialog>}
            <Content />
            <div className="flex items-center justify-between">
              {key === "taskList" && <Button variant="ghost" className="-ml-3 h-11 px-3 text-muted-foreground" asChild><Link to="/tasks">All tasks<ArrowRight className="ml-2 h-4 w-4" /></Link></Button>}
            </div>
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
