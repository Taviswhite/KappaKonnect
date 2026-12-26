import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Adapted from @flohoeller/profile-menu on 21st.dev, in the app's own colors.
export interface ProfileMenuItem {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  current?: boolean;
  danger?: boolean;
}

export interface ProfileSetup {
  done: number;
  total: number;
  /** The next step left to do. */
  next?: string;
  onContinue: () => void;
}

const ITEM = "min-h-11 cursor-pointer gap-3 rounded-xl px-3 text-[15px] focus:bg-muted [&_svg]:h-5 [&_svg]:w-5 [&_svg]:shrink-0";

function Setup({ done, total, next, onContinue }: ProfileSetup) {
  // Fills once the menu is open, so the progress is seen to move.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="px-3 pb-1.5 pt-2.5">
      <div className="flex items-baseline justify-between text-sm"><span className="font-medium">Profile setup</span><span className="tabular-nums text-muted-foreground">{done}/{total}</span></div>
      <div role="progressbar" aria-label="Profile setup" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="mt-2 h-1 overflow-hidden rounded-full bg-foreground/10">
        <div className="h-full origin-left rounded-full bg-accent transition-transform delay-100 duration-700 ease-out" style={{ transform: `scaleX(${filled ? done / total : 0})` }} />
      </div>
      {next && (
        <DropdownMenuItem onSelect={onContinue} className="group -mx-2 mt-1 min-h-11 cursor-pointer gap-2 rounded-xl px-2 focus:bg-foreground/5">
          <span className="min-w-0 flex-1 truncate"><span className="text-muted-foreground">Next:</span> {next}</span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-focus:translate-x-0.5" aria-hidden="true" />
        </DropdownMenuItem>
      )}
    </div>
  );
}

/** Who is signed in, what they can do, and how much of their profile is left to fill in. `children` is the button. */
export function ProfileMenu({ name, email, avatar, groups, setup, children }: {
  name: string; email?: string | null; avatar: ReactNode; groups: ProfileMenuItem[][]; setup?: ProfileSetup; children: ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-[1.375rem] border-border bg-muted p-1.5 shadow-xl">
        <div className="rounded-2xl border border-border bg-card p-2 shadow-sm">
          <div className="flex items-center gap-3.5 px-2.5 pb-3 pt-2">
            {avatar}
            <div className="min-w-0"><p className="truncate font-semibold">{name}</p>{email && <p className="truncate text-sm text-muted-foreground">{email}</p>}</div>
          </div>
          {groups.filter((g) => g.length).map((group, i) => (
            <div key={group[0].id} className={cn(i > 0 && "mt-1.5 border-t border-border pt-1.5")}>
              {group.map((item) => (
                <DropdownMenuItem key={item.id} onSelect={item.onSelect} aria-current={item.current ? "true" : undefined}
                  className={cn(ITEM, item.danger ? "text-destructive focus:text-destructive" : "[&_svg]:text-muted-foreground focus:[&_svg]:text-foreground")}>
                  {item.icon}<span className="min-w-0 flex-1 truncate">{item.label}</span>
                </DropdownMenuItem>
              ))}
            </div>
          ))}
        </div>
        {setup && <Setup {...setup} />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
