import { activeChapterId } from "@/lib/active-chapter";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { UpcomingEvents } from "@/components/dashboard/UpcomingEvents";
import { SendAnnouncementDialog } from "@/components/dialogs/SendAnnouncementDialog";
import { CreateEventDialog } from "@/components/dialogs/CreateEventDialog";
import { Calendar, Megaphone } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { showErrorToast } from "@/lib/error-handler";
import { Button } from "@/components/ui/button";
import {
  DashboardPreferences,
  DashboardSectionKey,
  getDashboardOrder,
  getDashboardPreferences,
} from "@/lib/dashboard-preferences";
import { FeaturedAlumni } from "@/components/dashboard/FeaturedAlumni";
import { RecentActivity } from "@/components/dashboard/RecentActivity";
import { TaskList } from "@/components/dashboard/TaskList";
import { AttendanceCheckInCard } from "@/components/dashboard/AttendanceCheckInCard";
import { EBoardCard } from "@/components/dashboard/EBoardCard";
import { ChapterAdvisors } from "@/components/dashboard/ChapterAdvisors";
import { fetchAlumniList } from "@/lib/alumni-data";

const Index = () => {
  const { hasRole, user } = useAuth();

  const [dashboardPreferences, setDashboardPreferences] = useState<DashboardPreferences>(
    () => getDashboardPreferences(user?.id),
  );
  const [dashboardOrder, setDashboardOrder] = useState<DashboardSectionKey[]>(
    () => getDashboardOrder(user?.id),
  );

  useEffect(() => {
    setDashboardPreferences(getDashboardPreferences(user?.id));
    setDashboardOrder(getDashboardOrder(user?.id));
  }, [user?.id]);

  const canViewSensitiveStats =
    hasRole("admin") || hasRole("e_board") || hasRole("committee_chairman");
  // Matches the "E-Board and admins can create events" INSERT policy
  // (admin, e_board, committee_chairman) — kept distinct from
  // canViewSensitiveStats in case either definition changes independently.
  const canCreateEvents = canViewSensitiveStats;
  // Matches create_announcement's own authorization check (admin/e_board
  // only — notably not committee_chairman).
  const canSendAnnouncements = hasRole("admin") || hasRole("e_board");

  // Alumni list shared with Alumni page so counts always match
  const {
    data: alumniList = [],
    error: alumniError,
  } = useQuery({
    queryKey: ["alumni"],
    queryFn: () => fetchAlumniList(user),
    enabled: !!user,
  });

  if (alumniError) {
    showErrorToast(alumniError, "Failed to load alumni count");
  }

  const alumniCount = alumniList.length;

  // Active members stat should match Members page "Active" count
  const { data: activeMemberCount = 0, error: memberStatsError } = useQuery({
    queryKey: ["member-active-count"],
    queryFn: async () => {
      // Counted server-side: ordinary members cannot read other profiles directly.
      const { data, error } = await supabase.rpc("get_active_member_count", { _chapter_id: activeChapterId() });
      if (error) throw error;
      return data ?? 0;
    },
    enabled: canViewSensitiveStats,
  });

  if (memberStatsError) {
    showErrorToast(memberStatsError, "Failed to load member stats");
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="sr-only">Home</h1>
        {/* Ordered dashboard sections */}
        {dashboardOrder
          .filter((key) => dashboardPreferences[key])
          .map((key) => {
            switch (key) {
              case "stats":
                return (
                  <dl key={key} className="grid auto-cols-fr grid-flow-col divide-x divide-border rounded-lg border border-border bg-card">
                    {canViewSensitiveStats && (
                      <div className="p-4">
                        <dt className="text-sm text-muted-foreground">Active members</dt>
                        <dd className="text-2xl font-bold tabular-nums">{activeMemberCount}</dd>
                      </div>
                    )}
                    <div className="p-4">
                      <dt className="text-sm text-muted-foreground">Alumni</dt>
                      <dd className="text-2xl font-bold tabular-nums">{alumniCount}</dd>
                    </div>
                  </dl>
                );
              case "recentActivity":
                return <RecentActivity key={key} />;
              case "quickActions": {
                if (!canCreateEvents && !canSendAnnouncements) return null;
                return (
                  <div key={key} className="flex flex-wrap gap-2">
                    {canCreateEvents && (
                      <CreateEventDialog>
                        <Button variant="outline" className="h-11 flex-1"><Calendar className="mr-2 h-4 w-4" />Add event</Button>
                      </CreateEventDialog>
                    )}
                    {canSendAnnouncements && (
                      <SendAnnouncementDialog>
                        <Button variant="outline" className="h-11 flex-1"><Megaphone className="mr-2 h-4 w-4" />Announce</Button>
                      </SendAnnouncementDialog>
                    )}
                  </div>
                );
              }
              case "advisors":
              case "eBoard": {
                const leadershipIndex = dashboardOrder.findIndex(
                  (k) => k === "advisors" || k === "eBoard"
                );
                if (key !== dashboardOrder[leadershipIndex]) return null;
                const advisorsFirst =
                  dashboardOrder[leadershipIndex] === "advisors";
                return (
                  <section
                    key="advisors-eBoard"
                    className="flex gap-3 w-full min-h-[200px] items-stretch"
                  >
                    <div className="flex-1 min-w-0 flex">
                      {advisorsFirst ? (
                        <ChapterAdvisors />
                      ) : (
                        <EBoardCard />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 flex">
                      {advisorsFirst ? (
                        <EBoardCard />
                      ) : (
                        <ChapterAdvisors />
                      )}
                    </div>
                  </section>
                );
              }
              case "upcomingEvents":
                return (
                  <section key={key}>
                    <UpcomingEvents />
                  </section>
                );
              case "attendanceCheckIn":
                return (
                  <section key={key}>
                    <AttendanceCheckInCard />
                  </section>
                );
              case "featuredAlumni":
                return (
                  <section key={key}>
                    <FeaturedAlumni />
                  </section>
                );
              case "taskList":
                return (
                  <section key={key}>
                    <TaskList />
                  </section>
                );
              default:
                return null;
            }
          })}
      </div>
    </AppLayout>
  );
};

export default Index;
