import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function HomeList<T extends { id: string }>({ items, isLoading, isError, onRetry, empty, boxed, children }: {
  items: T[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  empty: string;
  /** Inside a card, as on the pages of Administration. */
  boxed?: boolean;
  children: (item: T) => ReactNode;
}) {
  if (isLoading) return <div className="h-20 animate-pulse bg-muted/50" role="status" aria-label="Loading" />;
  if (isError) {
    return (
      <div className="flex items-center justify-between gap-3 py-4" role="alert">
        <p className="font-medium text-foreground">Could not load</p>
        <Button variant="outline" onClick={() => onRetry()}>Retry</Button>
      </div>
    );
  }
  if (!items?.length) return <p className="py-4 text-muted-foreground">{empty}</p>;
  return (
    <ul className={cn("divide-y divide-border", boxed && "panel px-4")}>
      {items.map((item) => <li key={item.id}>{children(item)}</li>)}
    </ul>
  );
}
