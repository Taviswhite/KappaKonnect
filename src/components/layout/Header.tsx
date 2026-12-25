import { fetchChapterRoles } from "@/lib/chapter-roles";
import { activeChapterId } from "@/lib/active-chapter";
import { Bell, Building2, Check, Plus, QrCode, Search, User, LogOut, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useUnreadCount } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { formatCrossingDisplay, resolveAvatarUrl } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Calendar, CheckSquare, Users, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { useMemberDirectory } from "@/hooks/use-member-directory";

export function Header() {
  const { profile, roles, signOut, chapters, activeChapter, switchChapter, isPlatformOwner } = useAuth();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const unreadCount = useUnreadCount();
  const isHome = useLocation().pathname === "/";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  // Accounts made without a name fall back to the part before the @.
  const firstName = profile?.full_name?.split(" ")[0].split("@")[0] || "Member";

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // Global search
  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ["global-search", searchQuery],
    queryFn: async () => {
      if (!searchQuery.trim() || searchQuery.length < 2) return { adminUserIds: [], events: [], tasks: [], documents: [] };

      const [chapterRoles, eventsResult, tasksResult, documentsResult] = await Promise.all([
        fetchChapterRoles(),
        supabase.from("events").select("id, title, start_time").eq("chapter_id", activeChapterId()).ilike("title", `%${searchQuery}%`).limit(5),
        supabase.from("tasks").select("id, title, status").eq("chapter_id", activeChapterId()).ilike("title", `%${searchQuery}%`).limit(5),
        supabase.from("documents").select("id, name, file_type").eq("chapter_id", activeChapterId()).ilike("name", `%${searchQuery}%`).limit(5),
      ]);

      return {
        adminUserIds: chapterRoles.filter((r) => r.role === "admin").map((r) => r.user_id),
        events: eventsResult.data || [],
        tasks: tasksResult.data || [],
        documents: documentsResult.data || [],
      };
    },
    enabled: searchOpen && searchQuery.length >= 2,
  });

  const { data: directory = [], isLoading: directoryLoading } = useMemberDirectory({
    enabled: searchOpen && searchQuery.length >= 2,
  });

  const memberResults = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (term.length < 2 || !searchResults) return [];
    const adminUserIds = new Set(searchResults.adminUserIds);
    return directory
      .filter((m) => m.full_name.toLowerCase().includes(term) && !adminUserIds.has(m.user_id))
      .slice(0, 5);
  }, [directory, searchQuery, searchResults]);

  const searchResultsLoading = searchLoading || directoryLoading;

  const totalResults = memberResults.length + 
    (searchResults?.events.length || 0) + 
    (searchResults?.tasks.length || 0) + 
    (searchResults?.documents.length || 0);

  const primaryRole = roles[0]?.role || "member";
  const roleLabel = primaryRole.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase());

  const handleSearchResultClick = (type: string) => {
    setSearchOpen(false);
    setSearchQuery("");
    switch (type) {
      case "member":
        navigate(`/members`);
        break;
      case "event":
        navigate(`/events`);
        break;
      case "task":
        navigate(`/tasks`);
        break;
      case "document":
        navigate(`/documents`);
        break;
    }
  };

  return (
    <header
      className={cn(
        "z-30 pt-[env(safe-area-inset-top)]",
        isHome
          ? "rounded-b-3xl bg-crimson text-crimson-foreground lg:rounded-none"
          : "sticky top-0 border-b border-border bg-background/95 backdrop-blur-md",
      )}
    >
      <div className={cn("flex items-center justify-between gap-3 px-3 sm:px-6", isHome ? "h-24" : "h-14 sm:h-16")}>
        <div className="min-w-0 pl-1">
          {isHome ? (
            <>
              <p className="text-sm opacity-90">{greeting},</p>
              <h1 className="truncate font-body text-2xl font-bold tracking-normal">{firstName}</h1>
              {activeChapter && <p className="truncate text-sm opacity-90">{activeChapter.name}</p>}
            </>
          ) : (
            <span className="block truncate font-display text-lg font-bold text-foreground">KappaKonnect</span>
          )}
        </div>

        {/* Right Section */}
        <div className="ml-auto flex shrink-0 items-center sm:gap-2">
          <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Search" onClick={() => setSearchOpen(true)}>
            <Search className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Check in" asChild>
            <Link to="/attendance"><QrCode className="h-5 w-5" /></Link>
          </Button>
          <Button variant="ghost" size="icon" className="relative h-11 w-11" asChild>
            <Link to="/notifications" aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}>
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-[18px] text-accent-foreground">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>
          </Button>

          {/* Global Search Dialog */}
          <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>Search</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <Input
                  placeholder="Search members, events, tasks, documents..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full"
                  autoFocus
                />
                {searchQuery.length >= 2 && (
                  <div className="max-h-[400px] overflow-y-auto space-y-4">
                    {searchResultsLoading ? (
                      <div className="text-center py-8 text-muted-foreground">Searching...</div>
                    ) : totalResults === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">No results found</div>
                    ) : (
                      <>
                        {memberResults.length > 0 && (
                          <div>
                            <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                              <Users className="w-4 h-4" />
                              Members ({memberResults.length})
                            </h4>
                            <div className="space-y-1">
                              {memberResults.map((member) => {
                                const crossing = formatCrossingDisplay({
                                  crossing_year: member.crossing_year,
                                  chapter: member.chapter,
                                  line_order: member.line_order,
                                });
                                return (
                                  <Button
                                    key={member.user_id}
                                    variant="ghost"
                                    className="w-full justify-start"
                                    onClick={() => handleSearchResultClick("member")}
                                  >
                                    {[crossing ? `${member.full_name} (${crossing})` : member.full_name, member.email].filter(Boolean).join(" – ")}
                                  </Button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        {searchResults && searchResults.events.length > 0 && (
                          <div>
                            <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                              <Calendar className="w-4 h-4" />
                              Events ({searchResults.events.length})
                            </h4>
                            <div className="space-y-1">
                              {searchResults.events.map((event) => (
                                <Button
                                  key={event.id}
                                  variant="ghost"
                                  className="w-full justify-start"
                                  onClick={() => handleSearchResultClick("event")}
                                >
                                  {event.title}
                                </Button>
                              ))}
                            </div>
                          </div>
                        )}
                        {searchResults && searchResults.tasks.length > 0 && (
                          <div>
                            <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                              <CheckSquare className="w-4 h-4" />
                              Tasks ({searchResults.tasks.length})
                            </h4>
                            <div className="space-y-1">
                              {searchResults.tasks.map((task) => (
                                <Button
                                  key={task.id}
                                  variant="ghost"
                                  className="w-full justify-start"
                                  onClick={() => handleSearchResultClick("task")}
                                >
                                  {task.title}
                                </Button>
                              ))}
                            </div>
                          </div>
                        )}
                        {searchResults && searchResults.documents.length > 0 && (
                          <div>
                            <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                              <FileText className="w-4 h-4" />
                              Documents ({searchResults.documents.length})
                            </h4>
                            <div className="space-y-1">
                              {searchResults.documents.map((doc) => (
                                <Button
                                  key={doc.id}
                                  variant="ghost"
                                  className="w-full justify-start"
                                  onClick={() => handleSearchResultClick("document")}
                                >
                                  {doc.name} ({doc.file_type})
                                </Button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex h-11 items-center gap-2 px-1.5 sm:gap-3" aria-label="Account menu">
                <Avatar className="h-9 w-9 border border-border">
                  <AvatarImage src={resolveAvatarUrl(profile?.avatar_url) || undefined} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-sm">
                    {profile?.full_name ? getInitials(profile.full_name) : "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden md:block text-left">
                  <p className="text-sm font-medium">{profile?.full_name || "Member"}</p>
                  <Badge variant="outline" className={cn("text-xs", isHome && "border-current text-current")}>
                    {roleLabel}
                  </Badge>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 bg-background border border-border shadow-lg z-50">
              <DropdownMenuLabel className="font-display">My Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {chapters.map((c) => (
                <DropdownMenuItem
                  key={c.id}
                  onClick={() => {
                    if (c.id === activeChapter?.id) return;
                    switchChapter(c.id);
                    navigate("/");
                  }}
                  className="cursor-pointer min-h-11"
                  aria-current={c.id === activeChapter?.id ? "true" : undefined}
                >
                  <Check className={`w-4 h-4 mr-2 ${c.id === activeChapter?.id ? "" : "invisible"}`} aria-hidden="true" />
                  <span className="truncate">{c.name}</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem onClick={() => navigate("/join")} className="cursor-pointer">
                <Plus className="w-4 h-4 mr-2" />
                Join a chapter
              </DropdownMenuItem>
              {isPlatformOwner && (
                <DropdownMenuItem onClick={() => navigate("/platform")} className="cursor-pointer">
                  <Building2 className="w-4 h-4 mr-2" />
                  Manage chapters
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/profile")} className="cursor-pointer">
                <User className="w-4 h-4 mr-2" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/notifications")} className="cursor-pointer">
                <Bell className="w-4 h-4 mr-2" />
                Notifications
                {unreadCount > 0 && (
                  <Badge variant="destructive" className="ml-auto h-5 min-w-5 px-1.5 text-xs">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </Badge>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate("/settings")} className="cursor-pointer">
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut} className="text-destructive cursor-pointer">
                <LogOut className="w-4 h-4 mr-2" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
