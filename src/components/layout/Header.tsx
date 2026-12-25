import { activeChapterId } from "@/lib/active-chapter";
import { Bell, Building2, Check, Plus, Search, User, LogOut, Settings } from "lucide-react";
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
import { useLocation, useNavigate } from "react-router-dom";
import { useUnreadCount } from "@/lib/navigation";
import { useHideOnScroll } from "@/hooks/use-hide-on-scroll";
import { cn, formatCrossingDisplay, resolveAvatarUrl } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Calendar, CheckSquare, Users, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { useDirectory } from "@/lib/directory";

export function Header() {
  const { profile, roles, signOut, chapters, activeChapter, switchChapter, isPlatformOwner } = useAuth();
  const navigate = useNavigate();
  const overlay = useLocation().pathname === "/";
  const [hidden, show] = useHideOnScroll();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const unreadCount = useUnreadCount();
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
      if (!searchQuery.trim() || searchQuery.length < 2) return { events: [], tasks: [], documents: [] };

      const [eventsResult, tasksResult, documentsResult] = await Promise.all([
        supabase.from("events").select("id, title, start_time").eq("chapter_id", activeChapterId()).ilike("title", `%${searchQuery}%`).limit(5),
        supabase.from("tasks").select("id, title, status").eq("chapter_id", activeChapterId()).ilike("title", `%${searchQuery}%`).limit(5),
        supabase.from("documents").select("id, name, file_type").eq("chapter_id", activeChapterId()).ilike("name", `%${searchQuery}%`).limit(5),
      ]);

      return {
        events: eventsResult.data || [],
        tasks: tasksResult.data || [],
        documents: documentsResult.data || [],
      };
    },
    enabled: searchOpen && searchQuery.length >= 2,
  });

  const { data: directory = [], isLoading: directoryLoading } = useDirectory(searchOpen && searchQuery.length >= 2);

  const memberResults = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (term.length < 2) return [];
    return directory
      .filter((m) => m.full_name.toLowerCase().includes(term))
      .slice(0, 5);
  }, [directory, searchQuery]);

  const searchResultsLoading = searchLoading || directoryLoading;

  const totalResults = memberResults.length + 
    (searchResults?.events.length || 0) + 
    (searchResults?.tasks.length || 0) + 
    (searchResults?.documents.length || 0);

  const primaryRole = roles[0]?.role || "member";
  const roleLabel = primaryRole.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase());

  const goTo = (path: string) => {
    setSearchOpen(false);
    setSearchQuery("");
    navigate(path);
  };

  return (
    // On Home it takes no room of its own, so the photo starts at the very top.
    <header onFocusCapture={show} className={cn("sticky top-0 z-30", overlay && "h-0")}>
      <div className={cn("pt-[env(safe-area-inset-top)] transition-transform duration-200", hidden && !searchOpen && "-translate-y-full", !overlay && "bg-background/95 backdrop-blur-md")}>
      <div className="flex h-16 items-center gap-2 px-3 sm:px-6">
        <button type="button" onClick={() => setSearchOpen(true)}
          className={cn("flex h-11 min-w-0 flex-1 items-center gap-3 rounded-full border px-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:max-w-xl",
            overlay ? "border-white/30 bg-black/15 font-medium text-white backdrop-blur-sm hover:bg-black/30" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
          <Search className="h-5 w-5 shrink-0" aria-hidden="true" />Search
        </button>
        <div className="ml-auto flex shrink-0 items-center">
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
                                    key={member.key}
                                    variant="ghost"
                                    className="w-full justify-start"
                                    onClick={() => goTo(`/members?q=${encodeURIComponent(member.full_name)}`)}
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
                                  onClick={() => goTo(`/events/${event.id}`)}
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
                                  onClick={() => goTo(`/tasks/${task.id}`)}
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
                                  onClick={() => goTo("/documents")}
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
                <div className={cn("hidden text-left md:block", overlay && "rounded-full bg-black/30 px-3 py-1 text-white backdrop-blur-sm")}>
                  <p className="text-sm font-medium">{profile?.full_name || "Member"}</p>
                  <Badge variant="outline" className={cn("text-xs", overlay && "border-white/40 text-white")}>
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
      </div>
    </header>
  );
}
