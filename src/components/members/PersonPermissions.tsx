import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import type { Permission } from "@/lib/permissions";

// Permissions for features that are not in the app yet are left out.
const LABELS: Partial<Record<Permission, string>> = {
  manage_events: "Manage events", manage_announcements: "Post announcements", moderate_feed: "Moderate the feed", manage_tasks: "Manage all tasks", manage_requirements: "Manage requirements",
  manage_documents: "Manage documents", manage_members: "Manage members", view_analytics: "View analytics", use_tasks: "Use tasks",
};

/** Exceptions to what a member's role allows. Admins only. */
export function PersonPermissions({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["member-permissions", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_member_permissions", { _chapter_id: activeChapterId(), _user_id: userId });
      if (error) throw error;
      return data;
    },
  });
  const change = async (permission: string, value: string) => {
    // The function accepts null to clear an exception; the generated type does not say so.
    const granted = (value === "default" ? null : value === "allow") as boolean;
    const { error } = await supabase.rpc("set_member_permission", { _chapter_id: activeChapterId(), _user_id: userId, _permission: permission, _granted: granted });
    if (error) toast.error("Could not change the permission");
    await Promise.all([queryClient.invalidateQueries({ queryKey: ["member-permissions", userId] }), queryClient.invalidateQueries({ queryKey: ["my-permissions"] })]);
  };
  if (!data) return null;
  return (
    <details className="rounded-md border border-border">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 font-medium">Permissions</summary>
      <ul className="divide-y divide-border border-t border-border px-3">
        {data.filter((p) => LABELS[p.permission as Permission]).map((p) => (
          <li key={p.permission} className="flex min-h-12 items-center justify-between gap-3">
            <label htmlFor={`permission-${p.permission}`} className="text-sm">{LABELS[p.permission as Permission]}</label>
            <select id={`permission-${p.permission}`} value={!p.overridden ? "default" : p.allowed ? "allow" : "block"} onChange={(e) => change(p.permission, e.target.value)}
              className="h-10 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="default">{p.overridden ? "Role default" : p.allowed ? "Allowed by role" : "Not allowed by role"}</option>
              <option value="allow">Allow</option>
              <option value="block">Block</option>
            </select>
          </li>
        ))}
      </ul>
    </details>
  );
}
