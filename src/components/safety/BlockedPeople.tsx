import { BlockButton } from "@/components/safety/BlockButton";
import { personById, useDirectory } from "@/lib/directory";
import { useBlocked } from "@/lib/safety";

/** Shown in Settings once there is someone on it. */
export function BlockedPeople() {
  const { data: blocked = [] } = useBlocked();
  const { data: people = [] } = useDirectory();
  if (!blocked.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="section-title">Blocked people</h2>
      <ul className="panel divide-y divide-border px-4">
        {blocked.map((id) => {
          const name = personById(people, id)?.full_name ?? "Former member";
          return <li key={id} className="flex min-h-16 items-center justify-between gap-3"><span className="truncate font-medium">{name}</span><BlockButton userId={id} name={name} /></li>;
        })}
      </ul>
    </section>
  );
}
