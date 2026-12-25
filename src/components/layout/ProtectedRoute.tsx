import { Link, Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth, type AppRole } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { usePermissions, type Permission } from "@/lib/permissions";

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** When set, the user needs at least one of these roles to see the page. */
  requireAnyRole?: AppRole[];
  /** Lets in anyone with one of these permissions, as well as `requireAnyRole`. */
  requireAnyPermission?: Permission[];
  /** Set for pages that work without a chapter. */
  allowWithoutChapter?: boolean;
}

function FullPageLoading() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-red-700 flex items-center justify-center animate-pulse">
          <span className="text-xl font-display font-bold text-primary-foreground">K</span>
        </div>
        <p className="text-muted-foreground">Loading...</p>
      </div>
    </div>
  );
}

function AccessDenied() {
  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="glass-card rounded-2xl p-8 max-w-md text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-destructive mx-auto" aria-hidden="true" />
        <h1 className="text-xl font-display font-bold text-foreground">Access denied</h1>
        <p className="text-sm text-muted-foreground">You don't have permission to view this page.</p>
        <Button asChild variant="hero">
          <Link to="/">Back to dashboard</Link>
        </Button>
      </div>
    </main>
  );
}

// Client-side gating only decides what to render. Every privileged read and
// write is still enforced by RLS and server-side checks.
export function ProtectedRoute({ children, requireAnyRole, requireAnyPermission, allowWithoutChapter }: ProtectedRouteProps) {
  const { user, loading, hasRole, activeChapter, accountError } = useAuth();
  const location = useLocation();
  const permissions = usePermissions();

  if (loading) return <FullPageLoading />;

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (accountError && !allowWithoutChapter) {
    return (
      <main className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-4">
        <p role="alert">Couldn't load your account.</p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </main>
    );
  }

  if (!activeChapter && !allowWithoutChapter) {
    return <Navigate to="/join" replace />;
  }

  if ((requireAnyRole || requireAnyPermission) && !requireAnyRole?.some((role) => hasRole(role))) {
    if (requireAnyPermission && permissions.isLoading) return <FullPageLoading />;
    if (!requireAnyPermission?.some((p) => permissions.data?.includes(p))) return <AccessDenied />;
  }

  return <>{children}</>;
}
