import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { NotificationSettings } from "@/components/notifications/NotificationSettings";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

const Notifications = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: !!user,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select("id, title, message, link, read, created_at")
        .eq("user_id", user!.id).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
  });
  const run = async (action: PromiseLike<{ error: unknown }>) => {
    const { error } = await action;
    if (error) toast.error("Could not update notifications");
    await Promise.all([queryClient.invalidateQueries({ queryKey: ["notifications"] }), queryClient.invalidateQueries({ queryKey: ["unread-notifications-count"] })]);
  };
  const read = (id: string) => run(supabase.from("notifications").update({ read: true }).eq("id", id));

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="page-title">Notifications</h1>
          {data?.some((n) => !n.read) && <Button variant="outline" className="h-11" onClick={() => run(supabase.from("notifications").update({ read: true }).eq("user_id", user!.id).eq("read", false))}>Mark all read</Button>}
        </div>
        <NotificationSettings />
        <HomeList boxed items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty="No notifications">
          {(n) => {
            const body = (
              <>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{!n.read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" role="img" aria-label="Unread" />}{n.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</span>
                </span>
                <span className="block whitespace-pre-line break-words text-sm text-muted-foreground">{n.message}</span>
              </>
            );
            const open = () => { if (!n.read) void read(n.id); };
            return (
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  {n.link && /^https:\/\//i.test(n.link) ? <a href={n.link} target="_blank" rel="noopener noreferrer" onClick={open} className="block py-3">{body}</a>
                    : n.link && /^\/[^/]/.test(n.link) ? <Link to={n.link} onClick={open} className="block py-3">{body}</Link>
                    : <button type="button" onClick={open} className="block w-full py-3 text-left">{body}</button>}
                </div>
                <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 text-muted-foreground" aria-label={`Delete ${n.title}`} onClick={() => run(supabase.from("notifications").delete().eq("id", n.id))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            );
          }}
        </HomeList>
      </div>
    </AppLayout>
  );
};

export default Notifications;
