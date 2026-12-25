import { cn } from "@/lib/utils";

export const RequirementBar = ({ value, max, label, bad }: { value: number; max: number; label: string; bad?: boolean }) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} className="h-1.5 overflow-hidden rounded-full bg-muted">
    <div className={cn("h-full rounded-full", bad ? "bg-destructive" : "bg-accent")} style={{ width: `${Math.min(100, max ? (100 * value) / max : 0)}%` }} />
  </div>
);
