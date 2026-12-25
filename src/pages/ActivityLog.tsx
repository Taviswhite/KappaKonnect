import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { activeChapterId } from "@/lib/active-chapter";
import { personById, useDirectory } from "@/lib/directory";
import { formatIn } from "@/lib/time";

const DONE: Record<string, string> = { insert: "added", update: "changed", delete: "removed" };
const words = (s: string) => s.replace(/_/g, " ").replace(/\b(insert|update|delete)$/, (w) => DONE[w]).replace(/^./, (c) => c.toUpperCase());
const ISO = /^\d{4}-\d\d-\d\dT/;
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
/** Plain "name: value" pairs; ids mean nothing to a reader. */
const describe = (details: Json, zone: string) =>
  details && typeof details === "object" && !Array.isArray(details)
    ? Object.entries(details).filter(([, v]) => v !== null && v !== "" && typeof v !== "object" && !UUID.test(String(v))).map(([k, v]) => `${words(k)}: ${ISO.test(String(v)) ? formatIn(String(v), zone, { month: "short", day: "numeric", year: "numeric" }) : v === true ? "yes" : v === false ? "no" : v}`).join(" · ") : "";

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
        <div><Button variant="ghost" className="-ml-3 h-11" asChild><Link to="/admin"><ArrowLeft className="mr-2 h-5 w-5" />Administration</Link></Button><h1 className="text-2xl font-bold">Activity log</h1></div>
        <HomeList items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty="Nothing recorded">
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
