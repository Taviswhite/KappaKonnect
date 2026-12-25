import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function HomeSection({ title, to, children }: { title: string; to?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-1 flex min-h-11 items-center justify-between">
        <h2 className="font-body text-lg font-semibold tracking-normal text-foreground">{title}</h2>
        {to && (
          <Link to={to} aria-label={`All: ${title}`} className="flex min-h-11 items-center px-2 text-sm font-medium text-gold hover:underline">
            All
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const frame = "overflow-hidden rounded-lg border border-border bg-card";

export function HomeList<T extends { id: string }>({ items, isLoading, isError, onRetry, empty, children }: {
  items: T[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  empty: string;
  children: (item: T) => ReactNode;
}) {
  if (isLoading) return <div className={`${frame} h-20 animate-pulse`} role="status" aria-label="Loading" />;
  if (isError) {
    return (
      <div className={`${frame} flex items-center justify-between gap-3 p-4`} role="alert">
        <p className="font-medium text-foreground">Could not load</p>
        <Button variant="outline" onClick={() => onRetry()}>Retry</Button>
      </div>
    );
  }
  if (!items?.length) return <p className={`${frame} p-4 font-medium text-muted-foreground`}>{empty}</p>;
  return (
    <ul className={`${frame} divide-y divide-border`}>
      {items.map((item) => <li key={item.id}>{children(item)}</li>)}
    </ul>
  );
}
