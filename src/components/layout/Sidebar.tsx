import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, QrCode, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AccountAvatar, AccountMenu } from "@/components/layout/AccountMenu";
import { useAuth } from "@/contexts/AuthContext";
import logo from "@/assets/logo.jpeg";
import { isCurrent, useNavigation } from "@/lib/navigation";

interface SidebarProps {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}

export function Sidebar({ mobileOpen, setMobileOpen, collapsed, setCollapsed }: SidebarProps) {
  const location = useLocation();
  const { profile } = useAuth();
  const { main: navItems, more } = useNavigation();
  // These three are in the account menu.
  const bottomItems = more.filter((i) => !["/profile", "/notifications", "/settings"].includes(i.path));

  // Close mobile menu on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, setMobileOpen]);

  // Close mobile menu on resize to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [setMobileOpen]);

  return (
    <>
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden transition-opacity duration-300"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 h-screen bg-sidebar border-r border-sidebar-border flex flex-col",
          "transition-all duration-300 ease-in-out",
          // Desktop: show based on collapsed state
          "hidden lg:flex",
          collapsed ? "lg:w-20" : "lg:w-64",
          // Mobile: controlled by mobileOpen
          mobileOpen && "!flex w-72"
        )}
      >
        {/* Logo */}
        <div className="flex items-center justify-between p-4 border-b border-sidebar-border">
          <div className={cn("flex items-center gap-3 transition-all duration-300", collapsed && !mobileOpen && "justify-center w-full")}>
            <img
              src={logo}
              alt="Kappa Alpha Psi Logo"
              className="w-10 h-10 rounded-lg object-contain"
            />
            <div className={cn(
              "transition-all duration-300 overflow-hidden",
              collapsed && !mobileOpen ? "w-0 opacity-0" : "w-auto opacity-100"
            )}>
              <h1 className="font-display font-bold text-lg text-foreground whitespace-nowrap">KappaKonnect</h1>
            </div>
          </div>
          {/* Mobile close button */}
          {mobileOpen && (
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-2 rounded-lg text-muted-foreground hover:bg-sidebar-accent transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <div className="p-3 pb-0">
          <Link to="/scan" aria-label="Scan to check in"
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-accent font-semibold text-accent-foreground transition-colors hover:bg-accent/90">
            <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
            {!(collapsed && !mobileOpen) && "Scan to check in"}
          </Link>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = isCurrent(item.path, location.pathname);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group",
                  isActive
                    ? "bg-crimson text-crimson-foreground "
                    : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  collapsed && !mobileOpen && "justify-center"
                )}
              >
                <item.icon className={cn("w-5 h-5 shrink-0 transition-all duration-200", isActive && "text-crimson-foreground")} />
                <span className={cn(
                  "font-medium transition-all duration-300 overflow-hidden whitespace-nowrap",
                  collapsed && !mobileOpen ? "w-0 opacity-0" : "w-auto opacity-100"
                )}>{item.label}</span>
                {!!item.badge && !(collapsed && !mobileOpen) && (
                  <span className="ml-auto rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-foreground">{item.badge}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Items */}
        <div className="p-3 space-y-1 border-t border-sidebar-border">
          {bottomItems.map((item) => {
            const isActive = isCurrent(item.path, location.pathname);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                  isActive
                    ? "bg-crimson text-crimson-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  collapsed && !mobileOpen && "justify-center"
                )}
              >
                <item.icon className="w-5 h-5 shrink-0" />
                <span className={cn(
                  "font-medium transition-all duration-300 overflow-hidden whitespace-nowrap",
                  collapsed && !mobileOpen ? "w-0 opacity-0" : "w-auto opacity-100"
                )}>{item.label}</span>
              </Link>
            );
          })}

          <AccountMenu>
            <button type="button" aria-label="Profile and account" className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-sidebar-accent", collapsed && !mobileOpen && "justify-center")}>
              <AccountAvatar className="h-8 w-8" />
              {!(collapsed && !mobileOpen) && <span className="min-w-0 truncate font-medium">{profile?.full_name || "Account"}</span>}
            </button>
          </AccountMenu>
          {/* Collapse Button - Desktop only */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex items-center gap-3 px-3 py-2.5 rounded-lg w-full text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all duration-200"
          >
            {collapsed ? (
              <ChevronRight className="w-5 h-5 shrink-0 mx-auto" />
            ) : (
              <>
                <ChevronLeft className="w-5 h-5 shrink-0" />
                <span className="font-medium">Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
