import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AdminTitle } from "@/components/layout/AdminTitle";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { describe, words } from "@/lib/audit";
import { personById, useDirectory } from "@/lib/directory";
import { formatIn } from "@/lib/time";

const ActivityLog = () => {
  const { activeChapter } = useAuth();
  const { data: people = [] } = useDirectory();
  const [limit, setLimit] = useState(100);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["audit-log", activeChapter?.id, limit],
    queryFn: async () => {
      const { data, error } = await supabase.from("audit_log").select("id, user_id, action_type, target_type, target_id, details, created_at").eq("chapter_id", activeChapterId()).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return data;
    },
  });
  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-4">
        <AdminTitle>Activity log</AdminTitle>
        <HomeList boxed items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty="Nothing recorded">
          {(e) => {
            const about = e.target_type === "member" ? personById(people, e.target_id)?.full_name : undefined;
            const detail = describe(e.details, activeChapter!.timezone);
            return (
              <div className="py-3"><p className="font-medium">{words(e.action_type)}{about && ` · ${about}`}</p>{detail && <p className="break-words text-sm">{detail}</p>}
                <p className="text-sm text-muted-foreground">{personById(people, e.user_id)?.full_name ?? (e.user_id ? "Former member" : "KappaKonnect")} · {formatIn(e.created_at, activeChapter!.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p></div>
            );
          }}
        </HomeList>
        {data?.length === limit && <Button variant="outline" className="h-11 w-full" onClick={() => setLimit((n) => n + 200)}>Show more</Button>}
      </div>
    </AppLayout>
  );
};

export default ActivityLog;
