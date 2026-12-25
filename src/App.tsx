import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Events from "./pages/Events";
import Members from "./pages/Members";
import Tasks from "./pages/Tasks";
import { MembersOnly } from "./components/layout/MembersOnly";
import Announcements from "./pages/Announcements";
import ChapterSettings from "./pages/ChapterSettings";
import RequirementDetail from "./pages/RequirementDetail";
import Requirements from "./pages/Requirements";
import TaskDetail from "./pages/TaskDetail";
import Feed from "./pages/Feed";
import EventDetail from "./pages/EventDetail";
import CheckIn from "./pages/CheckIn";
import Scan from "./pages/Scan";
import AlumniProfile from "./pages/AlumniProfile";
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
            <AuthProvider>
              <Routes>
                <Route path="/auth" element={<Auth />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/join" element={<ProtectedRoute allowWithoutChapter><JoinChapter /></ProtectedRoute>} />
                <Route path="/platform" element={<ProtectedRoute allowWithoutChapter><Platform /></ProtectedRoute>} />
                <Route path="/blocked" element={<Blocked />} />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requireAnyRole={["admin", "e_board"]}>
                      <Administration />
                    </ProtectedRoute>
                  }
                />
                <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                <Route path="/events" element={<ProtectedRoute><Events /></ProtectedRoute>} />
                <Route path="/events/:id" element={<ProtectedRoute><EventDetail /></ProtectedRoute>} />
                <Route path="/announcements" element={<ProtectedRoute><Announcements /></ProtectedRoute>} />
                <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
                <Route path="/admin/violations" element={<ProtectedRoute requireAnyRole={["admin", "e_board"]}><Violations /></ProtectedRoute>} />
                <Route path="/admin/log" element={<ProtectedRoute requireAnyRole={["admin", "e_board"]}><ActivityLog /></ProtectedRoute>} />
                <Route path="/admin/chapter" element={<ProtectedRoute requireAnyRole={["admin", "e_board"]}><ChapterSettings /></ProtectedRoute>} />
                <Route path="/tasks/:id" element={<ProtectedRoute><MembersOnly><TaskDetail /></MembersOnly></ProtectedRoute>} />
                <Route path="/requirements" element={<ProtectedRoute><MembersOnly><Requirements /></MembersOnly></ProtectedRoute>} />
                <Route path="/requirements/:id" element={<ProtectedRoute><RequirementDetail /></ProtectedRoute>} />
                <Route path="/feed" element={<ProtectedRoute><Feed /></ProtectedRoute>} />
                <Route path="/scan" element={<ProtectedRoute><Scan /></ProtectedRoute>} />
                <Route path="/c/:code" element={<CheckIn />} />
                <Route path="/members" element={<ProtectedRoute><Members /></ProtectedRoute>} />
                <Route path="/tasks" element={<ProtectedRoute><MembersOnly><Tasks /></MembersOnly></ProtectedRoute>} />
                <Route path="/meetings" element={<Navigate to="/events?view=meetings" replace />} />
                <Route path="/attendance" element={<Navigate to="/scan" replace />} />
                <Route path="/alumni" element={<Navigate to="/members?view=alumni" replace />} />
                <Route path="/alumni/:id" element={<ProtectedRoute><AlumniProfile /></ProtectedRoute>} />
                <Route path="/documents" element={<ProtectedRoute><Documents /></ProtectedRoute>} />
                <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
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
