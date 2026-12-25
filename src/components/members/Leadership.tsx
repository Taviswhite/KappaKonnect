import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { positionLabel, type Leaders, type Person } from "@/lib/directory";
import { cn, resolveAvatarUrl } from "@/lib/utils";

function Picture({ person, className }: { person?: Person; className: string }) {
  const initials = (person?.full_name ?? "").split(/\s+/).filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <Avatar className={cn("rounded-none", className)}>
      <AvatarImage src={resolveAvatarUrl(person?.avatar_url)} alt="" className="aspect-auto object-cover" />
      <AvatarFallback className="rounded-none bg-crimson font-semibold text-crimson-foreground">{initials}</AvatarFallback>
    </Avatar>
  );
}

function LeaderCard({ office, person, onOpen }: { office: string; person?: Person; onOpen: (p: Person) => void }) {
  const face = "relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border border-border text-left";
  const body = (
    <>
      <Picture person={person} className="h-full w-full text-4xl" />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-12 text-white">
        <span className="line-clamp-2 break-words font-semibold leading-tight">{person?.full_name ?? "Not assigned"}</span>
        <span className="mt-0.5 block text-sm text-white/85">{office}</span>
      </span>
    </>
  );
  return person
    ? <button type="button" onClick={() => onOpen(person)} className={cn(face, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}>{body}</button>
    : <div className={face}>{body}</div>;
}

/** The chapter advisor and the Polemarch side by side, with the E-Board in a line under them. */
export function Leadership({ leaders: { advisors, polemarch, eboard }, onOpen }: { leaders: Leaders; onOpen: (p: Person) => void }) {
  return (
    <>
      <div className={cn("grid gap-3", advisors.length > 1 ? "grid-cols-3" : "grid-cols-2")}>
        <LeaderCard office="Chapter Advisor" person={advisors[0]} onOpen={onOpen} />
        <LeaderCard office="Polemarch" person={polemarch} onOpen={onOpen} />
        {advisors.slice(1).map((p) => <LeaderCard key={p.key} office="Chapter Advisor" person={p} onOpen={onOpen} />)}
      </div>
      {eboard.length > 0 && (
        <section>
          <h2 className="py-2 text-base font-semibold">E-Board</h2>
          <ul className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
            {eboard.map((p) => (
              <li key={p.key} className="w-24 shrink-0">
                <button type="button" onClick={() => onOpen(p)} className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Picture person={p} className="h-24 w-24 rounded-xl text-xl" />
                  <span className="mt-1.5 line-clamp-2 break-words text-sm font-medium leading-tight">{p.full_name}</span>
                  <span className="mt-0.5 line-clamp-2 text-xs text-gold">{positionLabel(p)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
