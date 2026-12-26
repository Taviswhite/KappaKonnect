import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/contexts/AuthContext";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Events from "./pages/Events";
import Members from "./pages/Members";
import Tasks from "./pages/Tasks";
import { AppShell } from "./components/layout/AppLayout";
import { MembersOnly } from "./components/layout/MembersOnly";
import AdminAnnouncements from "./pages/AdminAnnouncements";
import { ADMIN_PERMISSIONS } from "@/lib/permissions";
import ChapterSettings from "./pages/ChapterSettings";
import AdminObjective from "./pages/AdminObjective";
import AdminObjectives from "./pages/AdminObjectives";
import TaskDetail from "./pages/TaskDetail";
import AdminMembers from "./pages/AdminMembers";
import AdminPosts from "./pages/AdminPosts";
import CheckIn from "./pages/CheckIn";
import Scan from "./pages/Scan";
import AlumniProfile from "./pages/AlumniProfile";
import Careers from "./pages/Careers";
import Documents from "./pages/Documents";
import Notifications from "./pages/Notifications";
import Settings from "./pages/Settings";
import Profile from "./pages/Profile";
import ActivityLog from "./pages/ActivityLog";
import Administration from "./pages/Administration";
import Analytics from "./pages/Analytics";
import Violations from "./pages/Violations";
import JoinChapter from "./pages/JoinChapter";
import Platform from "./pages/Platform";
import AdminReports from "./pages/AdminReports";
import { Privacy, Rules, Support } from "./pages/Info";
import Blocked from "./pages/Blocked";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <ScrollToTop />
            <AuthProvider>
              <Routes>
                <Route path="/auth" element={<Auth />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/join" element={<ProtectedRoute allowWithoutChapter><JoinChapter /></ProtectedRoute>} />
                <Route path="/platform" element={<ProtectedRoute allowWithoutChapter><Platform /></ProtectedRoute>} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/rules" element={<Rules />} />
                <Route path="/support" element={<Support />} />
                <Route path="/blocked" element={<Blocked />} />
                <Route path="/announcements" element={<Navigate to="/" replace />} />
                <Route path="/requirements" element={<Navigate to="/?tab=tasks" replace />} />
                <Route path="/feed" element={<Navigate to="/" replace />} />
                <Route path="/scan" element={<ProtectedRoute><Scan /></ProtectedRoute>} />
                <Route path="/c/:code" element={<CheckIn />} />
                <Route path="/meetings" element={<Navigate to="/events?view=meetings" replace />} />
                <Route path="/attendance" element={<Navigate to="/scan" replace />} />
                <Route path="/alumni" element={<Navigate to="/members?view=alumni" replace />} />
                <Route element={<AppShell />}>
                  <Route path="/admin/reports" element={<ProtectedRoute requireAnyPermission={["moderate_feed"]}><AdminReports /></ProtectedRoute>} />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute requireAnyRole={["admin", "e_board"]} requireAnyPermission={ADMIN_PERMISSIONS}>
                        <Administration />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                  <Route path="/events/:id?" element={<ProtectedRoute><Events /></ProtectedRoute>} />
                  <Route path="/admin/announcements" element={<ProtectedRoute requireAnyPermission={["manage_announcements"]}><AdminAnnouncements /></ProtectedRoute>} />
                  <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
                  <Route path="/admin/violations" element={<ProtectedRoute requireAnyRole={["admin", "e_board"]}><Violations /></ProtectedRoute>} />
                  <Route path="/admin/log" element={<ProtectedRoute requireAnyRole={["admin", "e_board"]}><ActivityLog /></ProtectedRoute>} />
                  <Route path="/admin/chapter" element={<ProtectedRoute requireAnyRole={["admin", "e_board"]}><ChapterSettings /></ProtectedRoute>} />
                  <Route path="/tasks/:id" element={<ProtectedRoute><MembersOnly><TaskDetail /></MembersOnly></ProtectedRoute>} />
                  <Route path="/admin/objectives" element={<ProtectedRoute requireAnyPermission={["manage_requirements"]}><AdminObjectives /></ProtectedRoute>} />
                  <Route path="/admin/objectives/:id" element={<ProtectedRoute requireAnyPermission={["manage_requirements"]}><AdminObjective /></ProtectedRoute>} />
                  <Route path="/admin/members" element={<ProtectedRoute requireAnyRole={["admin"]} requireAnyPermission={["manage_members"]}><AdminMembers /></ProtectedRoute>} />
                  <Route path="/admin/posts" element={<ProtectedRoute requireAnyPermission={["moderate_feed"]}><AdminPosts /></ProtectedRoute>} />
                  <Route path="/members" element={<ProtectedRoute><Members /></ProtectedRoute>} />
                  <Route path="/tasks" element={<ProtectedRoute><MembersOnly><Tasks /></MembersOnly></ProtectedRoute>} />
                  <Route path="/alumni/:id" element={<ProtectedRoute><AlumniProfile /></ProtectedRoute>} />
                  <Route path="/careers" element={<ProtectedRoute><Careers /></ProtectedRoute>} />
                  <Route path="/documents" element={<ProtectedRoute><Documents /></ProtectedRoute>} />
                  <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
                  <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                  <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </ErrorBoundary>
);

export default App;
