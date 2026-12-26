import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { type Leaders, type Person } from "@/lib/directory";
import { cn, resolveAvatarUrl } from "@/lib/utils";

/** Fills its box with the photo, or with initials when there is none. */
export function Picture({ person, className }: { person?: Person; className: string }) {
  const initials = (person?.full_name ?? "").split(/\s+/).filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return (
    <Avatar className={cn("rounded-none", className)}>
      <AvatarImage src={resolveAvatarUrl(person?.avatar_url)} alt="" className="aspect-auto object-cover object-[50%_20%]" />
      <AvatarFallback className="rounded-none bg-crimson font-semibold text-crimson-foreground">{initials}</AvatarFallback>
    </Avatar>
  );
}

export function LeaderCard({ office, person, onOpen }: { office: string | null; person?: Person; onOpen: (p: Person) => void }) {
  const face = "relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border border-border text-left";
  const body = (
    <>
      <Picture person={person} className="h-full w-full text-4xl" />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-12 text-white">
        <span className="line-clamp-2 break-words font-semibold leading-tight">{person?.full_name ?? "Not assigned"}</span>
        {office && <span className="mt-0.5 line-clamp-2 text-sm text-white/85">{office}</span>}
      </span>
    </>
  );
  return person
    ? <button type="button" onClick={() => onOpen(person)} className={cn(face, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}>{body}</button>
    : <div className={face}>{body}</div>;
}

/** The chapter advisor and whoever holds the first title side by side, with the E-Board in a line under them. */
export function Leadership({ leaders: { advisor, head, headTitle, eboard }, onOpen }: { leaders: Leaders; onOpen: (p: Person) => void }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <LeaderCard office="Chapter Advisor" person={advisor} onOpen={onOpen} />
        {headTitle && <LeaderCard office={headTitle} person={head} onOpen={onOpen} />}
      </div>
      {eboard.length > 0 && (
        <ul aria-label="E-Board" className="-mx-3 flex gap-3 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {eboard.map((p) => <li key={p.key} className="w-32 shrink-0 sm:w-40"><LeaderCard office={p.title?.trim() || "Title not set"} person={p} onOpen={onOpen} /></li>)}
        </ul>
      )}
    </>
  );
}
