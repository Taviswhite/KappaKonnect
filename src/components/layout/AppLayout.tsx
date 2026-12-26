import { ReactNode, useState, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AppNavBar } from "./AppNavBar";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

const SIDEBAR_COLLAPSED_KEY = "kc_sidebar_collapsed";

/** Holds the navigation, once, around every signed-in page. Pages change inside it, so the bar never moves or reloads. */
export function AppShell() {
  const { user, activeChapter, loading } = useAuth();
  // An event opens over its list, which is still the same page.
  const page = useLocation().pathname.replace(/^\/events\/.*/, "/events");
  const ready = !loading && !!user && !!activeChapter;
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  });

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
  }, [collapsed]);

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop-only persistent sidebar; mobile uses the floating nav below */}
      {ready && (
        <Sidebar
          mobileOpen={false}
          setMobileOpen={() => {}}
          collapsed={collapsed}
          setCollapsed={setCollapsed}
        />
      )}
      <div className={cn("transition-[padding] duration-300", ready && (collapsed ? "lg:pl-20" : "lg:pl-64"))}>
        {ready && <ErrorBoundary><TopBar className={collapsed ? "lg:left-20" : "lg:left-64"} /></ErrorBoundary>}
        <div key={page} className="page-in"><Outlet /></div>
      </div>
      {ready && (
        <ErrorBoundary>
          <div className="lg:hidden">
            <AppNavBar />
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
}

/** The space a page sits in, inside AppShell. */
export function AppLayout({ children }: { children: ReactNode }) {
  const home = useLocation().pathname === "/";
  return (
    <main className={cn("p-3 sm:p-4 md:p-6 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6 min-h-screen", !home && "pt-[calc(4rem+env(safe-area-inset-top))] sm:pt-[calc(4.5rem+env(safe-area-inset-top))] md:pt-[calc(4.75rem+env(safe-area-inset-top))]")}>
      {children}
    </main>
  );
}
