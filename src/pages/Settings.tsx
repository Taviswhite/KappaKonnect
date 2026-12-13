import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Shield,
  Bell,
  Palette,
  Lock,
  Save,
  AlertTriangle,
  LayoutDashboard,
  Users,
  Calendar,
  CheckSquare,
  GraduationCap,
  Activity,
  ListTodo,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { validateNewPassword } from "@/lib/password-policy";
import { PrivacySettingsCard } from "@/components/settings/PrivacySettingsCard";
import {
  DashboardPreferences,
  DashboardSectionKey,
  getDashboardOrder,
  getDashboardPreferences,
  resetDashboardPreferences,
  updateDashboardOrder,
  updateDashboardPreferences,
} from "@/lib/dashboard-preferences";

const USER_PREFS_KEY_PREFIX = "kc_user_prefs_";
const USER_NOTIFICATIONS_KEY_PREFIX = "kc_user_notifications_";

const DASHBOARD_SECTION_CONFIG: Record<
  DashboardSectionKey,
  { icon: typeof Users; label: string; description: string }
> = {
  stats: { icon: Users, label: "Stats", description: "Member, event, and task counts" },
  quickActions: { icon: CheckSquare, label: "Quick Actions", description: "Shortcuts to common tasks" },
  advisors: { icon: Shield, label: "Chapter Advisors", description: "Your advisory team at a glance" },
  upcomingEvents: { icon: Calendar, label: "Upcoming Events", description: "List of upcoming events" },
  attendanceCheckIn: { icon: CheckSquare, label: "Attendance Check-In", description: "Card to open attendance check-in for the next event" },
  featuredAlumni: { icon: GraduationCap, label: "Featured Alumni", description: "Highlighted alumni from your chapter" },
  eBoard: { icon: Users, label: "Executive Board", description: "Highlight chapter E-board members" },
  taskList: { icon: ListTodo, label: "My Tasks", description: "Your personal task list" },
  recentActivity: { icon: Activity, label: "Recent Activity", description: "Latest updates from your chapter" },
};

export default function Settings() {
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const [mounted, setMounted] = useState(false);

  // Avoid hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  const [preferences, setPreferences] = useState({
    theme: theme || "system",
    language: "en",
    timezone: "America/New_York",
  });

  // Sync preferences with theme
  useEffect(() => {
    if (mounted && theme) {
      setPreferences((p) => ({ ...p, theme: theme }));
    }
  }, [theme, mounted]);

  const [notifications, setNotifications] = useState({
    email: true,
    push: true,
    events: true,
    payments: true,
    tasks: true,
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const [dashboardPreferences, setDashboardPreferences] =
    useState<DashboardPreferences>(() => getDashboardPreferences(user?.id));
  const [dashboardOrder, setDashboardOrder] = useState<DashboardSectionKey[]>(
    () => getDashboardOrder(user?.id),
  );

  useEffect(() => {
    setDashboardPreferences(getDashboardPreferences(user?.id));
    setDashboardOrder(getDashboardOrder(user?.id));
  }, [user?.id]);

  // Load saved user preferences (non-dashboard) from localStorage
  useEffect(() => {
    if (typeof window === "undefined" || !user?.id) return;

    try {
      const baseKey = `${USER_PREFS_KEY_PREFIX}${user.id}`;
      const prefsRaw = window.localStorage.getItem(baseKey);
      if (prefsRaw) {
        const parsed = JSON.parse(prefsRaw) as Partial<typeof preferences>;
        setPreferences((prev) => ({ ...prev, ...parsed }));
      }

      // "payments" has no column in notification_preferences (Payments is a
      // not-yet-built feature — see Payments.tsx); keep that one switch's
      // state local until the feature itself exists. Everything else below
      // is overwritten by the real notification_preferences row once it loads.
      const notificationsRaw = window.localStorage.getItem(
        `${USER_NOTIFICATIONS_KEY_PREFIX}${user.id}`,
      );
      if (notificationsRaw) {
        const parsed = JSON.parse(notificationsRaw) as Partial<typeof notifications>;
        setNotifications((prev) => ({ ...prev, ...parsed }));
      }

    } catch {
      // If anything goes wrong reading stored preferences, fall back to defaults
    }
  }, [user?.id]);

  // Load the real notification_preferences row (email/push/events/tasks are
  // backed by actual columns; "payments" stays localStorage-only above since
  // Payments doesn't exist yet).
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("notification_preferences")
        .select("email_enabled, push_enabled, events_enabled, tasks_enabled")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled || error || !data) return;
      setNotifications((prev) => ({
        ...prev,
        email: data.email_enabled ?? prev.email,
        push: data.push_enabled ?? prev.push,
        events: data.events_enabled ?? prev.events,
        tasks: data.tasks_enabled ?? prev.tasks,
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleSavePreferences = () => {
    // Update theme immediately when changed
    if (preferences.theme && setTheme) {
      setTheme(preferences.theme);
    }
    if (typeof window !== "undefined" && user?.id) {
      window.localStorage.setItem(
        `${USER_PREFS_KEY_PREFIX}${user.id}`,
        JSON.stringify(preferences),
      );
    }
    toast({
      title: "Preferences Updated",
      description: "Your preferences have been saved.",
    });
  };

  const handleSaveNotifications = async () => {
    if (typeof window !== "undefined" && user?.id) {
      // "payments" has no backing column yet (see the loader above); keep it
      // in localStorage so the switch still remembers its state locally.
      window.localStorage.setItem(
        `${USER_NOTIFICATIONS_KEY_PREFIX}${user.id}`,
        JSON.stringify(notifications),
      );
    }

    if (user?.id) {
      const { error } = await supabase.from("notification_preferences").upsert(
        {
          user_id: user.id,
          email_enabled: notifications.email,
          push_enabled: notifications.push,
          events_enabled: notifications.events,
          tasks_enabled: notifications.tasks,
        },
        { onConflict: "user_id" },
      );
      if (error) {
        toast({
          title: "Couldn't save notification preferences",
          description: error.message,
          variant: "destructive",
        });
        return;
      }
    }

    toast({
      title: "Notification Settings Updated",
      description: "Your notification preferences have been saved.",
    });
  };

  const handleChangePassword = async () => {
    if (!user?.email) return;
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast({ title: "Missing fields", description: "Fill in all three password fields.", variant: "destructive" });
      return;
    }
    const passwordProblem = validateNewPassword(newPassword, confirmPassword);
    if (passwordProblem) {
      toast({ title: "Check your new password", description: passwordProblem, variant: "destructive" });
      return;
    }

    setIsChangingPassword(true);
    try {
      // Re-authenticate with the current password before allowing a change,
      // so an open session alone can't be used to take over the account.
      const { error: reauthError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (reauthError) {
        toast({ title: "Current password incorrect", description: "Please check your current password.", variant: "destructive" });
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        toast({ title: "Failed to update password", description: error.message, variant: "destructive" });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast({ title: "Password updated", description: "Your password has been changed." });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (
      !window.confirm(
        "Permanently delete your account? Your profile, roles and channel posts are removed. Direct messages you exchanged and chapter records stay with the other members, without your name. This cannot be undone.",
      )
    ) {
      return;
    }
    setIsDeletingAccount(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-account", { body: {} });
      if (error || !data?.ok) {
        toast({
          title: "Failed to delete account",
          description: data?.error || error?.message || "Please try again or contact an admin.",
          variant: "destructive",
        });
        return;
      }
      toast({ title: "Account deleted", description: "Your account has been permanently deleted." });
      await supabase.auth.signOut();
      window.location.href = "/auth";
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleDashboardToggle = (key: keyof DashboardPreferences, value: boolean) => {
    if (!user?.id) {
      setDashboardPreferences((prev) => ({ ...prev, [key]: value }));
      return;
    }
    const next = updateDashboardPreferences(user.id, (prev) => ({
      ...prev,
      [key]: value,
    }));
    setDashboardPreferences(next);
  };

  const handleResetDashboard = () => {
    if (!user?.id) return;
    resetDashboardPreferences(user.id);
    setDashboardPreferences(getDashboardPreferences(user.id));
    toast({
      title: "Dashboard reset",
      description: "Your dashboard layout has been reset to the default view.",
    });
  };

  const moveDashboardSection = (key: DashboardSectionKey, direction: "up" | "down") => {
    if (!user?.id) {
      setDashboardOrder((prev) => {
        const index = prev.indexOf(key);
        if (index === -1) return prev;
        const next = [...prev];
        const newIndex = direction === "up" ? index - 1 : index + 1;
        if (newIndex < 0 || newIndex >= next.length) return prev;
        const [item] = next.splice(index, 1);
        next.splice(newIndex, 0, item);
        return next;
      });
      return;
    }

    const next = updateDashboardOrder(user.id, (prev) => {
      const index = prev.indexOf(key);
      if (index === -1) return prev;
      const arr = [...prev];
      const newIndex = direction === "up" ? index - 1 : index + 1;
      if (newIndex < 0 || newIndex >= arr.length) return prev;
      const [item] = arr.splice(index, 1);
      arr.splice(newIndex, 0, item);
      return arr;
    });
    setDashboardOrder(next);
  };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-4xl mx-auto animate-fade-in">
        {/* Header */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground">
            Settings
          </h1>
          <p className="text-muted-foreground mt-1">
            Manage your account preferences and security
          </p>
        </div>

        <Tabs defaultValue="preferences" className="space-y-6">
          <TabsList className="bg-secondary/50 flex-wrap h-auto gap-1 p-1">
            <TabsTrigger value="preferences" className="flex items-center gap-2">
              <Palette className="w-4 h-4" />
              <span className="hidden sm:inline">Preferences</span>
            </TabsTrigger>
            <TabsTrigger value="notifications" className="flex items-center gap-2">
              <Bell className="w-4 h-4" />
              <span className="hidden sm:inline">Notifications</span>
            </TabsTrigger>
            <TabsTrigger value="privacy" className="flex items-center gap-2">
              <Shield className="w-4 h-4" />
              <span className="hidden sm:inline">Privacy</span>
            </TabsTrigger>
            <TabsTrigger value="security" className="flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <span className="hidden sm:inline">Security</span>
            </TabsTrigger>
          </TabsList>

          {/* Preferences Tab */}
          <TabsContent value="preferences" className="space-y-6">
            <Card className="glass-card border-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="w-5 h-5 text-primary" />
                  App Preferences
                </CardTitle>
                <CardDescription>
                  Customize your app experience
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="theme">Theme</Label>
                    <Select
                      value={mounted ? (preferences.theme || "system") : "system"}
                      onValueChange={(value) => {
                        setPreferences((p) => ({ ...p, theme: value }));
                        if (setTheme) {
                          setTheme(value);
                        }
                      }}
                    >
                      <SelectTrigger className="bg-secondary/30">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="light">Light</SelectItem>
                        <SelectItem value="dark">Dark</SelectItem>
                        <SelectItem value="system">System</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="language">Language</Label>
                    <Select
                      value={preferences.language}
                      onValueChange={(value) =>
                        setPreferences((p) => ({ ...p, language: value }))
                      }
                    >
                      <SelectTrigger className="bg-secondary/30">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">English</SelectItem>
                        <SelectItem value="es">Spanish</SelectItem>
                        <SelectItem value="fr">French</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="timezone">Timezone</Label>
                    <Select
                      value={preferences.timezone}
                      onValueChange={(value) =>
                        setPreferences((p) => ({ ...p, timezone: value }))
                      }
                    >
                      <SelectTrigger className="bg-secondary/30">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="America/New_York">Eastern Time</SelectItem>
                        <SelectItem value="America/Chicago">Central Time</SelectItem>
                        <SelectItem value="America/Denver">Mountain Time</SelectItem>
                        <SelectItem value="America/Los_Angeles">Pacific Time</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Separator />

                <div className="space-y-4">
                  <Accordion type="single" collapsible defaultValue={undefined}>
                    <AccordionItem value="dashboard-layout" className="border-none">
                      <AccordionTrigger className="hover:no-underline py-2">
                        <div className="flex items-center gap-2">
                          <LayoutDashboard className="w-4 h-4 text-primary" />
                          <div className="text-left">
                            <h3 className="text-sm font-semibold text-foreground">
                              Dashboard Layout
                            </h3>
                            <p className="text-xs text-muted-foreground font-normal">
                              Choose which sections appear on your home dashboard
                            </p>
                          </div>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                          {dashboardOrder.map((key) => {
                            const isFirst = dashboardOrder[0] === key;
                            const isLast = dashboardOrder[dashboardOrder.length - 1] === key;
                            const section = DASHBOARD_SECTION_CONFIG[key];
                            if (!section) return null;
                            const Icon = section.icon;

                            return (
                              <div
                                key={key}
                                className="flex items-center justify-between p-3 rounded-xl bg-secondary/20"
                              >
                                <div className="flex items-center gap-2">
                                  <Icon className="w-4 h-4 text-primary" />
                                  <div>
                                    <Label className="text-sm">{section.label}</Label>
                                    <p className="text-xs text-muted-foreground">
                                      {section.description}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    disabled={isFirst}
                                    onClick={() => moveDashboardSection(key, "up")}
                                  >
                                    ↑
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    disabled={isLast}
                                    onClick={() => moveDashboardSection(key, "down")}
                                  >
                                    ↓
                                  </Button>
                                  <Switch
                                    checked={dashboardPreferences[key]}
                                    onCheckedChange={(checked) =>
                                      handleDashboardToggle(key, checked)
                                    }
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex justify-end pt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleResetDashboard}
                            disabled={!user}
                          >
                            Reset dashboard to default
                          </Button>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>

                <div className="flex justify-end">
                  <Button onClick={handleSavePreferences}>
                    <Save className="w-4 h-4 mr-2" />
                    Save Preferences
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Notifications Tab */}
          <TabsContent value="notifications" className="space-y-6">
            <Card className="glass-card border-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-primary" />
                  Notification Preferences
                </CardTitle>
                <CardDescription>
                  Choose what notifications you receive
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/20">
                    <div className="space-y-0.5">
                      <Label>Email Notifications</Label>
                      <p className="text-sm text-muted-foreground">
                        Receive notifications via email
                      </p>
                    </div>
                    <Switch
                      checked={notifications.email}
                      onCheckedChange={(checked) =>
                        setNotifications((p) => ({ ...p, email: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/20">
                    <div className="space-y-0.5">
                      <Label>Push Notifications</Label>
                      <p className="text-sm text-muted-foreground">
                        Receive push notifications in browser
                      </p>
                    </div>
                    <Switch
                      checked={notifications.push}
                      onCheckedChange={(checked) =>
                        setNotifications((p) => ({ ...p, push: checked }))
                      }
                    />
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/20">
                    <div className="space-y-0.5">
                      <Label>Event Reminders</Label>
                      <p className="text-sm text-muted-foreground">
                        Get notified about upcoming events
                      </p>
                    </div>
                    <Switch
                      checked={notifications.events}
                      onCheckedChange={(checked) =>
                        setNotifications((p) => ({ ...p, events: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/20">
                    <div className="space-y-0.5">
                      <Label>Payment Reminders</Label>
                      <p className="text-sm text-muted-foreground">
                        Get notified about payment due dates
                      </p>
                    </div>
                    <Switch
                      checked={notifications.payments}
                      onCheckedChange={(checked) =>
                        setNotifications((p) => ({ ...p, payments: checked }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between p-4 rounded-xl bg-secondary/20">
                    <div className="space-y-0.5">
                      <Label>Task Assignments</Label>
                      <p className="text-sm text-muted-foreground">
                        Get notified when assigned new tasks
                      </p>
                    </div>
                    <Switch
                      checked={notifications.tasks}
                      onCheckedChange={(checked) =>
                        setNotifications((p) => ({ ...p, tasks: checked }))
                      }
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button onClick={handleSaveNotifications}>
                    <Save className="w-4 h-4 mr-2" />
                    Save Notifications
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Privacy Tab */}
          <TabsContent value="privacy" className="space-y-6">
            <PrivacySettingsCard />
          </TabsContent>

          {/* Security Tab */}
          <TabsContent value="security" className="space-y-6">
            <Card className="glass-card border-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="w-5 h-5 text-primary" />
                  Security Settings
                </CardTitle>
                <CardDescription>
                  Manage your account security
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="p-4 rounded-xl bg-secondary/20 space-y-1" role="note">
                  <p className="text-sm font-medium">Two-factor authentication</p>
                  <p className="text-sm text-muted-foreground">
                    Not available yet. Your account is protected by your password; use a unique password you don&apos;t use anywhere else.
                  </p>
                </div>

                <Separator />

                <div className="space-y-4">
                  <h4 className="font-medium flex items-center gap-2">
                    <Lock className="w-4 h-4" />
                    Change Password
                  </h4>
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="current_password">Current Password</Label>
                      <Input
                        id="current_password"
                        type="password"
                        placeholder="••••••••"
                        className="bg-secondary/30"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new_password">New Password</Label>
                      <Input
                        id="new_password"
                        type="password"
                        placeholder="••••••••"
                        className="bg-secondary/30"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirm_password">Confirm New Password</Label>
                      <Input
                        id="confirm_password"
                        type="password"
                        placeholder="••••••••"
                        className="bg-secondary/30"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button onClick={handleChangePassword} disabled={isChangingPassword}>
                      <Lock className="w-4 h-4 mr-2" />
                      {isChangingPassword ? "Updating..." : "Update Password"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Danger Zone */}
            <Card className="border-destructive/30 bg-destructive/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="w-5 h-5" />
                  Danger Zone
                </CardTitle>
                <CardDescription>
                  Irreversible and destructive actions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-destructive/10">
                  <div>
                    <p className="font-medium text-destructive">Delete Account</p>
                    <p className="text-sm text-muted-foreground">
                      Permanently delete your account and all data
                    </p>
                  </div>
                  <Button variant="destructive" size="sm" onClick={handleDeleteAccount} disabled={isDeletingAccount}>
                    {isDeletingAccount ? "Deleting..." : "Delete Account"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}