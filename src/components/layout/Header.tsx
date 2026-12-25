import { activeChapterId } from "@/lib/active-chapter";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useNavigate } from "react-router-dom";
import { useHideOnScroll } from "@/hooks/use-hide-on-scroll";
import { cn, formatCrossingDisplay } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Calendar, CheckSquare, Users, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { useDirectory } from "@/lib/directory";

/** Search, over the home photo. Slides away while scrolling down. */
export function Header() {
  const navigate = useNavigate();
  const [hidden, show] = useHideOnScroll();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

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

  const goTo = (path: string) => {
    setSearchOpen(false);
    setSearchQuery("");
    navigate(path);
  };

  return (
    // Takes no room of its own, so the photo starts at the very top.
    <header onFocusCapture={show} className="sticky top-0 z-30 h-0">
      <div className={cn("pt-[env(safe-area-inset-top)] transition-transform duration-200", hidden && !searchOpen && "-translate-y-full")}>
      <div className="flex h-16 items-center gap-2 px-3 sm:px-6">
        <button type="button" onClick={() => setSearchOpen(true)}
          className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-full border border-white/30 bg-black/15 px-4 text-left font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:max-w-xl">
          <Search className="h-5 w-5 shrink-0" aria-hidden="true" />Search
        </button>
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
      </div>
      </div>
    </header>
  );
}
