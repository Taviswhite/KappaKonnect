import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface FilterSection {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Value and name. The first is the default. */
  options: [string, string][];
}

/** Every filter of a page behind one button, which names what is chosen. */
export function FilterMenu({ sections, className }: { sections: FilterSection[]; className?: string }) {
  const changed = sections.filter((s) => s.value !== s.options[0][0]);
  const name = (s: FilterSection) => s.options.find(([value]) => value === s.value)?.[1];
  const chosen = (changed.length ? changed : sections.slice(0, 1)).map(name).join(", ");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" aria-label={`Filter: ${chosen}`} className={cn("h-11 min-w-0", changed.length > 0 && "border-foreground/60", className)}>
          <SlidersHorizontal className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{chosen}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[min(70dvh,var(--radix-dropdown-menu-content-available-height))] min-w-[220px] overflow-y-auto">
        {sections.map((s, i) => (
          <div key={s.label}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{s.label}</DropdownMenuLabel>
            <DropdownMenuRadioGroup aria-label={s.label} value={s.value} onValueChange={s.onChange}>
              {s.options.map(([value, label]) => <DropdownMenuRadioItem key={value} value={value} className="min-h-11">{label}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
