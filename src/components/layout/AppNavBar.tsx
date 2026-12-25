import { Link, useLocation } from "react-router-dom";
import { Menu } from "lucide-react";
import { AccountAvatar, AccountMenu } from "@/components/layout/AccountMenu";
import { cn } from "@/lib/utils";
import { isCurrent, useNavigation, type NavItem } from "@/lib/navigation";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const tab = (active: boolean) =>
  cn(
    "relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium tracking-tight",
    "transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active ? "bg-crimson text-crimson-foreground" : "text-muted-foreground hover:text-foreground",
  );

function TabContent({ item }: { item: Pick<NavItem, "label" | "icon" | "badge"> }) {
  return (
    <>
      <span className="relative">
        <item.icon className="h-5 w-5" aria-hidden="true" />
        {!!item.badge && (
          <span className="absolute -right-3.5 -top-1.5 min-w-[18px] rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-[18px] text-accent-foreground">
            <span aria-hidden="true">{item.badge > 99 ? "99+" : item.badge}</span>
            <span className="sr-only">{item.badge} open</span>
          </span>
        )}
      </span>
      <span className="truncate">{item.label}</span>
    </>
  );
}

export function AppNavBar() {
  const { pathname } = useLocation();
  const { main, more: all } = useNavigation();
  // These three are behind the profile button.
  const more = all.filter((i) => !["/profile", "/notifications", "/settings"].includes(i.path));
  const moreActive = more.some((i) => isCurrent(i.path, pathname));

  return (
    <div className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-lg items-center gap-2">
    <nav
      aria-label="Main"
      className="flex min-w-0 flex-1 items-center gap-0.5 rounded-full border border-border bg-card/95 p-1 shadow-lg backdrop-blur-md"
    >
      {main.map((item) => (
        <Link key={item.path} to={item.path} aria-current={isCurrent(item.path, pathname) ? "page" : undefined} className={tab(isCurrent(item.path, pathname))}>
          <TabContent item={item} />
        </Link>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger className={tab(moreActive)}>
          <TabContent item={{ label: "More", icon: Menu }} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" sideOffset={12} className="min-w-[200px]">
          {more.map((item) => (
            <DropdownMenuItem key={item.path} asChild>
              <Link
                to={item.path}
                aria-current={isCurrent(item.path, pathname) ? "page" : undefined}
                className={cn("flex min-h-11 cursor-pointer items-center gap-3", isCurrent(item.path, pathname) && "font-semibold text-foreground")}
              >
                <item.icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
      <AccountMenu>
        <button type="button" aria-label="Profile and account"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-border bg-card/95 shadow-lg backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <AccountAvatar className="h-12 w-12" />
        </button>
      </AccountMenu>
    </div>
  );
}
