import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { isCurrent, useNavigation } from "@/lib/navigation";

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
  const current = main.findIndex((item) => isCurrent(item.path, pathname));
  // Stays behind while the bar is on a page that has no tab, so it fades instead of sliding away.
  const last = useRef(0);
  if (current >= 0) last.current = current;

  return (
    <nav aria-label="Main"
      className={cn("fixed inset-x-6 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-sm rounded-full border border-border bg-card/95 p-1.5 shadow-lg backdrop-blur-md transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none",
        // Comes back for anyone moving through it with a keyboard.
        away ? "pointer-events-none translate-y-[calc(100%+2rem)] opacity-0 focus-within:pointer-events-auto focus-within:translate-y-0 focus-within:opacity-100" : "translate-y-0")}>
      <div className="relative flex">
        <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 rounded-full bg-crimson transition-[transform,opacity] duration-300 ease-out", current < 0 && "opacity-0")}
          style={{ width: `${100 / main.length}%`, transform: `translateX(${last.current * 100}%)` }} />
        {main.map((item, i) => (
          <Link key={item.path} to={item.path} aria-current={i === current ? "page" : undefined}
            className={cn("relative flex h-12 min-w-0 flex-1 items-center justify-center rounded-full transition-[color,transform] duration-200 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              i === current ? "text-crimson-foreground" : "text-muted-foreground hover:text-foreground")}>
            <span className="relative">
              <item.icon className="h-6 w-6" aria-hidden="true" />
              {!!item.badge && (
                <span className="absolute -right-3 -top-2 min-w-[18px] rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-[18px] text-accent-foreground ring-2 ring-card">
                  <span aria-hidden="true">{item.badge > 99 ? "99+" : item.badge}</span>
                  <span className="sr-only">{item.badge} open</span>
                </span>
              )}
            </span>
            <span className="sr-only">{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
