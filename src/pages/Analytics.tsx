import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download } from "lucide-react";
import { Link } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { downloadCsv } from "@/lib/csv";
import { useDirectory } from "@/lib/directory";
import { useCan } from "@/lib/permissions";

interface Report {
  members: number; alumni: number; joined: number; events: number; guests: number; average: number | null; rate: number | null;
  months: { month: string; events: number; present: number; rate: number | null }[];
  tasks: { done: number; open: number; overdue: number };
  requirements: { id: string; title: string; met: number; total: number }[];
  committees: { name: string; members: number; done: number; open: number }[];
}
const PERIODS = { "30": "Last 30 days", "90": "Last 90 days", "365": "Last 12 months" };
const percent = (rate: number | null) => (rate === null ? "–" : `${rate}%`);
const Meter = ({ value, label }: { value: number | null; label: string }) => (
  <span role="img" aria-label={label} className="block h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, value ?? 0)}%` }} /></span>
);

const Analytics = () => {
  const { activeChapter, hasRole } = useAuth();
  const allowed = useCan("view_analytics");
  const [days, setDays] = useState("90");
  const { data: people = [] } = useDirectory();
  const from = () => new Date(Date.now() - Number(days) * 86_400_000).toISOString();
  const { data, isError, refetch } = useQuery({
    queryKey: ["analytics", activeChapter?.id, days],
    enabled: allowed && !!activeChapter,
    queryFn: async () => {
      const [report, attendance] = await Promise.all([
        supabase.rpc("chapter_analytics", { _chapter_id: activeChapterId(), _from: from(), _to: new Date().toISOString() }),
        supabase.rpc("attendance_report", { _chapter_id: activeChapterId(), _from: from() }),
      ]);
      const error = report.error ?? attendance.error;
      if (error) throw error;
      return { report: report.data as unknown as Report, attendance: attendance.data! };
    },
  });
  const r = data?.report;
  const lowest = [...(data?.attendance ?? [])].filter((a) => a.rate !== null).sort((a, b) => a.rate - b.rate);
  const nameOf = (id: string) => people.find((p) => p.user_id === id)?.full_name ?? "Member";
  const stats: [string, string | number][] = r ? [["Members", r.members], ["Alumni", r.alumni], ["Joined", r.joined], ["Events held", r.events], ["Average turnout", r.average ?? "–"], ["Guests", r.guests], ["Attendance", percent(r.rate)], ["Tasks finished", r.tasks.done], ["Tasks overdue", r.tasks.overdue]] : [];
  const heading = "py-2 text-base font-semibold";

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          {(hasRole("admin") || hasRole("e_board")) && <Button variant="ghost" className="-ml-3 h-11" asChild><Link to="/admin"><ArrowLeft className="mr-2 h-5 w-5" />Administration</Link></Button>}
          <div className="flex min-h-11 items-center justify-between gap-2"><h1 className="text-2xl font-bold">Analytics</h1>
            {allowed && <select aria-label="Period" value={days} onChange={(e) => setDays(e.target.value)} className="h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}</div>
        </div>
        {!allowed ? <p className="text-muted-foreground">You don't have access to analytics.</p>
          : isError ? <div role="alert" className="flex items-center justify-between"><p className="font-medium">Could not load analytics</p><Button variant="outline" className="h-11" onClick={() => refetch()}>Retry</Button></div>
          : !r ? <div className="h-64 animate-pulse rounded-lg bg-muted/50" role="status" aria-label="Loading" /> : (
            <>
              <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border">{stats.map(([label, value]) => <div key={label} className="bg-background p-3"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-2xl font-bold tabular-nums">{value}</dd></div>)}</dl>
              <section><h2 className={heading}>By month</h2>
                <table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th className="py-2 font-normal">Month</th><th className="font-normal">Events</th><th className="font-normal">Turnout</th><th className="w-2/5 font-normal">Attendance</th></tr></thead>
                  <tbody>{r.months.map((m) => <tr key={m.month} className="border-t border-border"><td className="py-3 font-medium">{new Date(`${m.month}-15T12:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</td><td className="tabular-nums">{m.events}</td><td className="tabular-nums">{m.present}</td>
                    <td><span className="flex items-center gap-2"><span className="flex-1"><Meter value={m.rate} label={percent(m.rate)} /></span><span className="w-12 text-right tabular-nums">{percent(m.rate)}</span></span></td></tr>)}</tbody></table>
              </section>
              {r.requirements.length > 0 && <section><h2 className={heading}>Objectives</h2><ul className="divide-y divide-border">{r.requirements.map((q) => <li key={q.id} className="space-y-1.5 py-3"><Link to={`/admin/objectives/${q.id}`} className="flex justify-between gap-3 font-medium underline-offset-4 hover:underline"><span className="truncate">{q.title}</span><span className="shrink-0 tabular-nums text-muted-foreground">{q.met} of {q.total}</span></Link><Meter value={q.total ? (100 * q.met) / q.total : 0} label={`${q.met} of ${q.total} done`} /></li>)}</ul></section>}
              {r.committees.length > 0 && <section><h2 className={heading}>Committees</h2><ul className="divide-y divide-border">{r.committees.map((c) => <li key={c.name} className="flex min-h-12 items-center justify-between gap-3 py-2"><span className="truncate font-medium">{c.name}</span><span className="shrink-0 text-sm text-muted-foreground">{c.members} members · {c.done} done · {c.open} open</span></li>)}</ul></section>}
              {lowest.length > 0 && <section><div className="flex items-center justify-between"><h2 className={heading}>Attendance by member</h2>
                <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Export attendance to a spreadsheet" onClick={() => downloadCsv("attendance.csv", [["Name", "Rate", "Attended", "Eligible", "Excused"], ...lowest.map((a) => [nameOf(a.user_id), percent(a.rate), a.attended, a.eligible, a.excused])])}><Download className="h-5 w-5" /></Button></div>
                <ul className="divide-y divide-border">{lowest.map((a) => <li key={a.user_id} className="flex min-h-12 items-center justify-between gap-3 py-2"><span className="truncate font-medium">{nameOf(a.user_id)}</span><span className="shrink-0 text-sm tabular-nums text-muted-foreground">{percent(a.rate)} · {a.attended} of {a.eligible}{a.excused ? `, ${a.excused} excused` : ""}</span></li>)}</ul></section>}
            </>
          )}
      </div>
    </AppLayout>
  );
};

export default Analytics;
