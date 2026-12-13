import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { UpcomingEvents } from "@/components/dashboard/UpcomingEvents";
import { SendAnnouncementDialog } from "@/components/dialogs/SendAnnouncementDialog";
import { CreateEventDialog } from "@/components/dialogs/CreateEventDialog";
import { Users, Calendar, Megaphone, CalendarDays } from "lucide-react";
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
  const { profile, hasRole, user } = useAuth();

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

  const firstName = useMemo(
    () => profile?.full_name?.split(" ")[0] || "Member",
    [profile?.full_name]
  );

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
      const { data, error } = await supabase.rpc("get_active_member_count");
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
      <div className="space-y-8 sm:space-y-10">
        {/* Welcome */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground">
            Welcome back, <span className="gradient-text">{firstName}</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Here&apos;s what&apos;s happening in your chapter today.
          </p>
        </div>

        {/* Ordered dashboard sections */}
        {dashboardOrder
          .filter((key) => dashboardPreferences[key])
          .map((key) => {
            switch (key) {
              case "stats":
              case "recentActivity": {
                const statsAndActivityIndex = dashboardOrder.findIndex(
                  (k) => k === "stats" || k === "recentActivity"
                );
                if (key !== dashboardOrder[statsAndActivityIndex]) return null;
                return (
                  <section key="stats-recentActivity" className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
                    <div className="flex flex-col gap-4">
                      {canViewSensitiveStats && (
                        <StatCard
                          title="Active Members"
                          value={activeMemberCount}
                          change="Excludes admins & alumni"
                          icon={Users}
                          iconColor="primary"
                        />
                      )}
                      <StatCard
                        title="Alumni Network"
                        value={alumniCount}
                        change="Registered in directory"
                        icon={Calendar}
                        iconColor="accent"
                      />
                    </div>
                    <div className="min-h-0">
                      <RecentActivity />
                    </div>
                  </section>
                );
              }
              case "quickActions": {
                if (!canCreateEvents && !canSendAnnouncements) return null;
                return (
                  <section key={key} className="w-full">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 w-full">
                      {canCreateEvents && (
                      <CreateEventDialog>
                        <button
                          className="group glass-card rounded-xl p-4 sm:p-5 flex items-center gap-4 card-hover card-press text-left"
                          aria-label="Add event"
                        >
                          <div className="icon-container icon-container-primary group-hover:scale-105 transition-transform duration-150">
                            <Calendar className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2} />
                          </div>
                          <div>
                            <p className="font-semibold text-foreground">Add Event</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Schedule a new chapter event
                            </p>
                          </div>
                        </button>
                      </CreateEventDialog>
                      )}
                      {canCreateEvents && (
                      <CreateEventDialog>
                        <button
                          className="group glass-card rounded-xl p-4 sm:p-5 flex items-center gap-4 card-hover card-press text-left border border-border hover:border-primary/20 transition-colors duration-150"
                          aria-label="Schedule meeting"
                        >
                          <div className="icon-container icon-container-accent group-hover:scale-105 transition-transform duration-150">
                            <CalendarDays className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2} />
                          </div>
                          <div>
                            <p className="font-semibold text-foreground">Schedule Meeting</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Create a chapter or committee meeting
                            </p>
                          </div>
                        </button>
                      </CreateEventDialog>
                      )}
                      {canSendAnnouncements && (
                      <SendAnnouncementDialog>
                        <Button
                          variant="ghost"
                          className="group h-auto w-full justify-start glass-card rounded-xl p-4 sm:p-5 flex items-center gap-4 card-hover card-press border border-border hover:border-primary/20 transition-colors duration-150"
                        >
                          <div className="icon-container icon-container-accent group-hover:scale-105 transition-transform duration-150 shrink-0">
                            <Megaphone className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2} />
                          </div>
                          <div className="min-w-0 text-left">
                            <p className="font-semibold text-foreground text-sm sm:text-base truncate">Send Announcement</p>
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                              Notify all members
                            </p>
                          </div>
                        </Button>
                      </SendAnnouncementDialog>
                      )}
                    </div>
                  </section>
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
