import { useEffect, useState } from "react";
import { FeaturedPosts } from "@/components/dashboard/FeaturedPosts";
import { HomeTabs } from "@/components/dashboard/HomeTabs";
import { NotificationPrompt } from "@/components/dashboard/NotificationPrompt";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { PendingActions } from "@/components/dashboard/PendingActions";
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

  return (
    <AppLayout>
      <h1 className="sr-only">Home</h1>
      <FeaturedPosts />
      <div className="mx-auto max-w-3xl space-y-4">
        <QuickActions />
        <HomeTabs shown={shown.filter((key) => key !== "taskList" || usesTasks)} />
        <NotificationPrompt />
        <PendingActions />
      </div>
    </AppLayout>
  );
};

export default Index;
