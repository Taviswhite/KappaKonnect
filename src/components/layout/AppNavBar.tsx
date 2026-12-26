import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AccountAvatar, AccountMenu } from "@/components/layout/AccountMenu";
import { cn } from "@/lib/utils";
import { isCurrent, useNavigation, type NavItem } from "@/lib/navigation";

const tab = (active: boolean) =>
  cn(
    "relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium tracking-tight",
    "transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active ? "bg-crimson text-crimson-foreground" : "text-muted-foreground hover:text-foreground",
  );

function TabContent({ item }: { item: NavItem }) {
  return (
    <>
      <span className="relative">
        <item.icon className="h-5 w-5" aria-hidden="true" />
        {!!item.badge && (
          <span className="absolute -right-3.5 -top-1.5 min-w-[18px] rounded-full bg-accent ring-2 ring-card px-1 text-center text-[10px] font-semibold leading-[18px] text-accent-foreground">
            <span aria-hidden="true">{item.badge > 99 ? "99+" : item.badge}</span>
            <span className="sr-only">{item.badge} open</span>
          </span>
        )}
      </span>
      <span className="truncate">{item.label}</span>
    </>
  );
}

/** True while reading down a page. False again on the way up, at either end, and on a new page. */
function useScrolledAway(page: string) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    setAway(false);
    let last = window.scrollY;
    const opened = Date.now();
    const onScroll = () => {
      const y = window.scrollY;
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 24;
      // Going back puts the page where it was, which is not someone scrolling.
      if (y < 48 || atEnd || Date.now() - opened < 500) setAway(false);
      // Small wobbles of a resting finger do not count.
      else if (Math.abs(y - last) < 8) return;
      else setAway(y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [page]);
  return away;
}

export function AppNavBar() {
  const { pathname } = useLocation();
  const away = useScrolledAway(pathname);
  const main = useNavigation();

  return (
    <div className={cn("fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-lg items-center gap-2 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none",
      // Comes back for anyone moving through it with a keyboard.
      away ? "pointer-events-none translate-y-[calc(100%+2rem)] opacity-0 focus-within:pointer-events-auto focus-within:translate-y-0 focus-within:opacity-100" : "translate-y-0")}>
    <nav
      aria-label="Main"
      className="flex min-w-0 flex-1 items-center gap-0.5 rounded-full border border-border bg-card/95 p-1 shadow-lg backdrop-blur-md"
    >
      {main.map((item) => (
        <Link key={item.path} to={item.path} aria-current={isCurrent(item.path, pathname) ? "page" : undefined} className={tab(isCurrent(item.path, pathname))}>
          <TabContent item={item} />
        </Link>
      ))}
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
