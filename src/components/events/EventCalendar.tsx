import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChapterEvent } from "@/lib/events";
import { toZonedInput } from "@/lib/time";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const add = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** The chapter's calendar day for an instant, so every member sees an event on the same date. */
const dayIn = (instant: string | Date, zone: string) => toZonedInput(instant, zone).slice(0, 10);

export function EventCalendar({ events, zone, day, onDay, children }: {
  events: ChapterEvent[]; zone: string; day: string | null; onDay: (day: string) => void; children: (events: ChapterEvent[]) => ReactNode;
}) {
  const [span, setSpan] = useState<"month" | "week">("month");
  const today = dayIn(new Date(), zone);
  const selected = day ?? today;
  const date = dateOf(selected);
  const byDay = new Map<string, ChapterEvent[]>();
  for (const e of events) byDay.set(dayIn(e.start_time, zone), [...(byDay.get(dayIn(e.start_time, zone)) ?? []), e]);

  const sunday = add(date, -date.getDay());
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const cells = span === "week"
    ? Array.from({ length: 7 }, (_, i) => add(sunday, i))
    : [...Array<null>(first.getDay()).fill(null), ...Array.from({ length: new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() }, (_, i) => add(first, i))];
  const move = (by: number) => {
    if (span === "week") return onDay(keyOf(add(date, 7 * by)));
    const lastDay = new Date(date.getFullYear(), date.getMonth() + by + 1, 0).getDate();
    onDay(keyOf(new Date(date.getFullYear(), date.getMonth() + by, Math.min(date.getDate(), lastDay))));
  };
  const heading = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const shownDays = span === "week" ? cells.map((d) => keyOf(d!)).filter((k) => byDay.has(k)) : [selected];

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border p-2">
        <div className="flex items-center justify-between gap-1">
          <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Previous ${span}`} onClick={() => move(-1)}><ChevronLeft className="h-5 w-5" /></Button>
          <h2 className="min-w-0 truncate text-base font-semibold" aria-live="polite">{date.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
          <Button variant="ghost" size="icon" className="h-11 w-11" aria-label={`Next ${span}`} onClick={() => move(1)}><ChevronRight className="h-5 w-5" /></Button>
        </div>
        <div className="flex items-center justify-center gap-1 pb-2">
          {(["month", "week"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={span === s} onClick={() => setSpan(s)}
              className={cn("min-h-11 rounded-md px-4 text-sm font-medium capitalize transition-colors", span === s ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}>{s}</button>
          ))}
          {selected !== today && <button type="button" onClick={() => onDay(today)} className="min-h-11 rounded-md px-4 text-sm font-medium text-gold hover:underline">Today</button>}
        </div>
        <div className="grid grid-cols-7">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1 text-center text-xs text-muted-foreground">{d}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const key = keyOf(d);
            const count = byDay.get(key)?.length ?? 0;
            return (
              <button key={key} type="button" aria-pressed={selected === key} aria-current={key === today ? "date" : undefined} onClick={() => onDay(key)}
                aria-label={`${heading(d)}, ${count} ${count === 1 ? "event" : "events"}`}
                className={cn("flex h-11 flex-col items-center justify-center rounded-md text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected === key ? "bg-crimson font-bold text-crimson-foreground" : "hover:bg-muted", key === today && selected !== key && "font-bold text-gold")}>
                {d.getDate()}
                <span aria-hidden="true" className={cn("mt-0.5 h-1 w-3 rounded-full", count ? "bg-accent" : "bg-transparent")} />
              </button>
            );
          })}
        </div>
      </div>
      {shownDays.length === 0 && <p className="py-4 text-muted-foreground">No events this week</p>}
      {shownDays.map((key) => (
        <section key={key}>
          <h2 className="border-b-2 border-crimson py-2 text-base font-semibold">{heading(dateOf(key))}</h2>
          {children(byDay.get(key) ?? [])}
        </section>
      ))}
    </div>
  );
}
