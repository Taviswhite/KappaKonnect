import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function HomeSection({ title, to, children }: { title: string; to?: string; children: ReactNode }) {
  return (
    <section>
      <div className="flex min-h-11 items-center justify-between border-b-2 border-crimson">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {to && (
          <Link to={to} aria-label={`Open ${title}`} className="flex h-11 w-11 items-center justify-end text-muted-foreground transition-colors hover:text-foreground">
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function HomeList<T extends { id: string }>({ items, isLoading, isError, onRetry, empty, bare = false, children }: {
  items: T[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  empty: string;
  bare?: boolean;
  children: (item: T) => ReactNode;
}) {
  const frame = bare ? "bg-card" : "";
  if (isLoading) return <div className={`${frame} h-20 animate-pulse bg-muted/50`} role="status" aria-label="Loading" />;
  if (isError) {
    return (
      <div className={`${frame} flex items-center justify-between gap-3 p-4`} role="alert">
        <p className="font-medium text-foreground">Could not load</p>
        <Button variant="outline" onClick={() => onRetry()}>Retry</Button>
      </div>
    );
  }
  if (!items?.length) return <p className={`${frame} ${bare ? "p-4" : "py-4"} text-muted-foreground`}>{empty}</p>;
  return (
    <ul className={`${frame} divide-y divide-border`}>
      {items.map((item) => <li key={item.id}>{children(item)}</li>)}
    </ul>
  );
}
