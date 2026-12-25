import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useCan } from "@/lib/permissions";

/** Sends alumni home from member pages, unless a leader gave them access. The database refuses them the data either way. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const { hasRole } = useAuth();
  const granted = useCan("use_tasks");
  return hasRole("alumni") && !granted ? <Navigate to="/" replace /> : <>{children}</>;
}
