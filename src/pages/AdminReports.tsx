import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AdminTitle } from "@/components/layout/AdminTitle";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { FilterMenu } from "@/components/ui/filter-menu";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { personById, useDirectory } from "@/lib/directory";
import { REASONS, REPORT_KINDS, useReports, type ReportKind } from "@/lib/safety";
import { formatIn } from "@/lib/time";

/** Where each kind of thing can be removed. */
const WHERE: Record<ReportKind, [string, string]> = { post: ["/admin/posts", "Open posts"], job: ["/careers", "Open jobs"], profile: ["/admin/members", "Open member"], comment: ["/tasks", "Open tasks"] };

const AdminReports = () => {
  const { activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const [resolved, setResolved] = useState(false);
  const { data, isLoading, isError, refetch } = useReports(resolved);
  const { data: people = [] } = useDirectory();
  const mark = async (id: string) => {
    const { data: rows, error } = await supabase.from("content_reports").update({ resolved_at: resolved ? null : new Date().toISOString() }).eq("id", id).select("id");
    if (error || !rows.length) toast.error("Could not save");
    await Promise.all([["reports"], ["admin-waiting"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-4">
        <AdminTitle>Reports</AdminTitle>
        <FilterMenu sections={[{ label: "Show", value: resolved ? "resolved" : "", onChange: (v) => setResolved(v === "resolved"), options: [["", "Open"], ["resolved", "Resolved"]] }]} />
        <HomeList boxed items={data} isLoading={isLoading} isError={isError} onRetry={refetch} empty={resolved ? "None resolved" : "No open reports"}>
          {(r) => {
            const [to, label] = WHERE[r.kind as ReportKind];
            return (
              <article className="space-y-2 py-4">
                <h2 className="font-semibold">{REPORT_KINDS[r.kind as ReportKind]}{r.reported_user && `${r.kind === "profile" ? " of" : " by"} ${personById(people, r.reported_user)?.full_name ?? "a former member"}`}</h2>
                <p className="text-sm text-brand">{REASONS[r.reason as keyof typeof REASONS]}</p>
                {r.excerpt && <blockquote className="whitespace-pre-line break-words rounded-xl bg-muted/50 p-3 text-sm">{r.excerpt}</blockquote>}
                {r.details && <p className="whitespace-pre-line break-words text-sm">{r.details}</p>}
                <p className="text-sm text-muted-foreground">Reported by {personById(people, r.reported_by)?.full_name ?? "a former member"}, {formatIn(r.created_at, activeChapter!.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                <div className="flex gap-2 pt-1">
                  <Button variant="outline" className="flex-1" asChild><Link to={to}>{label}</Link></Button>
                  <Button variant="secondary" className="flex-1" onClick={() => mark(r.id)}>{resolved ? "Reopen" : "Resolve"}</Button>
                </div>
              </article>
            );
          }}
        </HomeList>
      </div>
    </AppLayout>
  );
};

export default AdminReports;
