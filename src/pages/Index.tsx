import { useEffect, useState } from "react";
import { FeaturedPosts } from "@/components/dashboard/FeaturedPosts";
import { HomeAnnouncements } from "@/components/dashboard/HomeNotices";
import { NotificationPrompt } from "@/components/dashboard/NotificationPrompt";
import { PendingActions } from "@/components/dashboard/PendingActions";
import { TaskList } from "@/components/dashboard/TaskList";
import { AppLayout } from "@/components/layout/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { getDashboardOrder, getDashboardPreferences, type DashboardSectionKey } from "@/lib/dashboard-preferences";
import { useCan } from "@/lib/permissions";

const Index = () => {
  const { user } = useAuth();
  const usesTasks = useCan("use_tasks");
  const [shown, setShown] = useState<DashboardSectionKey[]>([]);

  useEffect(() => {
    const preferences = getDashboardPreferences(user?.id);
    setShown(getDashboardOrder(user?.id).filter((key) => preferences[key]));
  }, [user?.id]);

  const sections: Record<DashboardSectionKey, React.ReactNode> = {
    announcements: <HomeAnnouncements />,
    taskList: usesTasks ? <TaskList /> : null,
  };

  return (
    <AppLayout>
      <h1 className="sr-only">Home</h1>
      <div className="mx-auto max-w-5xl space-y-6">
        <FeaturedPosts />
        <NotificationPrompt />
        <PendingActions />
        <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-2">
          {shown.map((key) => sections[key] && <div key={key}>{sections[key]}</div>)}
        </div>
      </div>
    </AppLayout>
  );
};

export default Index;
