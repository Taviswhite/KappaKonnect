import { useAuth } from "@/contexts/AuthContext";
import { useAttendanceReport } from "@/lib/attendance";

export function MyAttendance() {
  const { user } = useAuth();
  const { data } = useAttendanceReport();
  const mine = data?.find((r) => r.user_id === user?.id);
  if (!mine) return null;
  const items: [string, string | number][] = [
    ["Rate", mine.rate === null ? "–" : `${mine.rate}%`], ["Attended", mine.attended], ["Eligible", mine.eligible], ["Excused", mine.excused],
  ];
  return (
    <section aria-labelledby="attendance-heading">
      <h2 id="attendance-heading" className="mb-2 text-base font-semibold">Attendance</h2>
      <dl className="grid grid-cols-4 divide-x divide-border rounded-lg border border-border bg-card">
        {items.map(([name, value]) => (
          <div key={name} className="p-3">
            <dt className="text-xs text-muted-foreground sm:text-sm">{name}</dt>
            <dd className="text-lg font-bold tabular-nums sm:text-xl">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
