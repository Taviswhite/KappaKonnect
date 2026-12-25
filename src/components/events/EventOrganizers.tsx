import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { personById, useDirectory } from "@/lib/directory";
import type { ChapterEvent } from "@/lib/events";

/** Who runs the event. Everyone sees the names; people who manage it can add more. */
export function EventOrganizers({ event, canManage }: { event: ChapterEvent; canManage: boolean }) {
  const queryClient = useQueryClient();
  const { data: people = [] } = useDirectory();
  const { data } = useQuery({
    queryKey: ["event-organizers", event.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("event_organizers").select("user_id").eq("event_id", event.id);
      if (error) throw error;
      return data.map((r) => r.user_id);
    },
  });
  const all = [...new Set([event.created_by, ...(data ?? [])])].flatMap((id) => personById(people, id) ?? []);
  const run = async (action: PromiseLike<{ error: unknown }>) => {
    const { error } = await action;
    if (error) toast.error("Could not change the organizers");
    await Promise.all([["event-organizers", event.id], ["can-manage-event", event.id]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  };
  if (!all.length && !canManage) return null;
  return (
    <section className="space-y-2">
      <h2 className="section-title">Organizers</h2>
      <ul className="flex flex-wrap gap-2">
        {all.map((p) => (
          <li key={p.key} className="flex min-h-11 items-center rounded-xl bg-muted/60 pl-3 pr-3 text-sm font-medium">
            {p.full_name}
            {canManage && p.user_id !== event.created_by && (
              <Button variant="ghost" size="icon" className="-mr-3" aria-label={`Remove ${p.full_name} as an organizer`}
                onClick={() => run(supabase.from("event_organizers").delete().eq("event_id", event.id).eq("user_id", p.user_id!))}><X /></Button>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <select aria-label="Add an organizer" value="" className="field" onChange={(e) => run(supabase.from("event_organizers").insert({ event_id: event.id, user_id: e.target.value }))}>
          <option value="">Add an organizer</option>
          {people.filter((p) => p.key.startsWith("m:") && p.role !== "alumni" && !all.includes(p)).map((p) => <option key={p.key} value={p.user_id!}>{p.full_name}</option>)}
        </select>
      )}
    </section>
  );
}
