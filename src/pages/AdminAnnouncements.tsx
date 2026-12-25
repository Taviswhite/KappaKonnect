import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MoreVertical, Pin, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AnnouncementDialog } from "@/components/announcements/AnnouncementDialog";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AdminTitle } from "@/components/layout/AdminTitle";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FilterMenu } from "@/components/ui/filter-menu";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useAnnouncements, type Announcement } from "@/lib/announcements";
import { formatIn } from "@/lib/time";

const AdminAnnouncements = () => {
  const { activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [removing, setRemoving] = useState<Announcement | null>(null);
  const { data, isLoading, isError, refetch } = useAnnouncements({ archived });
  const day = (iso: string) => formatIn(iso, activeChapter!.timezone, { month: "short", day: "numeric", year: "numeric" });
  const reload = () => queryClient.invalidateQueries({ queryKey: ["announcements"] });

  const update = async (a: Announcement, row: TablesUpdate<"announcements">) => {
    const { error } = await supabase.from("announcements").update(row).eq("id", a.id);
    if (error) return void toast.error("Could not update the announcement");
    await reload();
  };
  const remove = async () => {
    const { error } = await supabase.from("announcements").delete().eq("id", removing!.id);
    setRemoving(null);
    if (error) return void toast.error("Could not delete the announcement");
    await reload();
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <AdminTitle>Announcements</AdminTitle>
          <AnnouncementDialog><Button className="h-11 bg-crimson text-crimson-foreground hover:bg-crimson/90"><Plus className="mr-1 h-5 w-5" />New</Button></AnnouncementDialog>
        </div>
        <FilterMenu sections={[{ label: "Show", value: archived ? "archived" : "", onChange: (v) => setArchived(v === "archived"), options: [["", "Current"], ["archived", "Archived"]] }]} />
        <HomeList boxed items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty={archived ? "Nothing archived" : "No announcements"}>
          {(a) => (
            <article className="py-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-base font-semibold">{a.pinned && <Pin className="h-4 w-4 shrink-0 fill-current text-brand" aria-label="Pinned" />}{a.title}</h2>
                  <p className="text-sm text-muted-foreground">{[day(a.created_at), a.archived_at ? null : !a.show_until ? "On Home until opened" : Date.parse(a.show_until) > Date.now() ? `On Home until ${day(a.show_until)}` : "No longer on Home"].filter(Boolean).join(" · ")}</p>
                </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="-mr-2 h-11 w-11 shrink-0" aria-label={`Options for ${a.title}`}><MoreVertical className="h-5 w-5" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[160px]">
                      <DropdownMenuItem className="min-h-11" onSelect={() => setEditing(a)}>Edit</DropdownMenuItem>
                      {!a.archived_at && <DropdownMenuItem className="min-h-11" onSelect={() => update(a, { pinned: !a.pinned })}>{a.pinned ? "Unpin" : "Pin"}</DropdownMenuItem>}
                      <DropdownMenuItem className="min-h-11" onSelect={() => update(a, a.archived_at ? { archived_at: null } : { archived_at: new Date().toISOString(), pinned: false })}>{a.archived_at ? "Restore" : "Archive"}</DropdownMenuItem>
                      <DropdownMenuItem className="min-h-11 text-destructive" onSelect={() => setRemoving(a)}>Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
              </div>
              <p className="mt-2 whitespace-pre-line break-words">{a.message}</p>
              {a.link && (/^https:\/\//i.test(a.link)
                ? <a href={a.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">Open link</a>
                : <Link to={a.link} className="mt-1 inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">Open</Link>)}
            </article>
          )}
        </HomeList>
      </div>
      {editing && <AnnouncementDialog announcement={editing} onClose={() => setEditing(null)} />}
      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete this announcement?</AlertDialogTitle><AlertDialogDescription>This cannot be undone. Archive it instead to keep a record.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default AdminAnnouncements;
