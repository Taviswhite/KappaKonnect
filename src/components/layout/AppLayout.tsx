import { ReactNode, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Header } from "./Header";
import { AppNavBar } from "./AppNavBar";
import { Sidebar } from "./Sidebar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { cn } from "@/lib/utils";

const SIDEBAR_COLLAPSED_KEY = "kc_sidebar_collapsed";

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const home = useLocation().pathname === "/";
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
      <Sidebar
        mobileOpen={false}
        setMobileOpen={() => {}}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />
      <div className={cn("transition-all duration-300", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        {home && <Header />}
        <main className={cn("p-3 sm:p-4 md:p-6 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-6 min-h-screen", !home && "pt-[calc(0.75rem+env(safe-area-inset-top))]")}>
          {children}
        </main>
      </div>
      <ErrorBoundary>
        <div className="lg:hidden">
          <AppNavBar />
        </div>
      </ErrorBoundary>
    </div>
  );
}
