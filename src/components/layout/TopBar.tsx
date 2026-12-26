import { useState } from "react";
import { ArrowLeft, Bell, Search } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AccountAvatar, AccountMenu } from "@/components/layout/AccountMenu";
import { SearchDialog } from "@/components/layout/SearchDialog";
import { useUnreadCount } from "@/lib/navigation";
import { pageFor } from "@/lib/page-titles";
import { cn } from "@/lib/utils";

/** The name of the page, with search, notifications and the account. Over Home's picture it floats. */
export function TopBar({ className }: { className?: string }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const unread = useUnreadCount();
  const [searching, setSearching] = useState(false);
  const { title, back, detail } = pageFor(pathname);
  const home = pathname === "/";
  const Title = detail ? "p" : "h1";
  const round = cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    home ? "bg-background/70 backdrop-blur-md hover:bg-background/90" : "hover:bg-muted");
  return (
    <header className={cn("fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)] transition-[left] duration-300", !home && "bg-background/90 backdrop-blur-md", className)}>
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-1.5 px-3 sm:px-4 md:px-6">
        {back && (
          <button type="button" aria-label="Back" className={cn(round, "-ml-2")}
            // The first page of a visit has nothing before it.
            onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(back))}>
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        {/* Home needs no name on it; it is kept for screen readers. */}
        <Title key={title} className={home ? "sr-only" : "min-w-0 truncate text-xl font-bold tracking-tight animate-in fade-in-0 slide-in-from-left-2 duration-200"}>{title}</Title>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button type="button" aria-label="Search" className={round} onClick={() => setSearching(true)}><Search className="h-5 w-5" /></button>
          <Link to="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className={cn(round, "relative")}>
            <Bell className="h-5 w-5" />
            {unread > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-[18px] text-accent-foreground">{unread > 99 ? "99+" : unread}</span>}
          </Link>
          <AccountMenu>
            <button type="button" aria-label="Profile and account" className={round}><AccountAvatar className="h-9 w-9" /></button>
          </AccountMenu>
        </div>
      </div>
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </header>
  );
}
