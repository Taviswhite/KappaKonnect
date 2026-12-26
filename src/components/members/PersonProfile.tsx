import { Flag, HandHelping, Linkedin, Mail, MessageCircle, Pencil, Phone, Star, X, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { AskMentor } from "@/components/careers/MentorDialogs";
import { Achievements } from "@/components/members/Achievements";
import { Picture } from "@/components/members/Leadership";
import { BlockButton } from "@/components/safety/BlockButton";
import { ReportDialog } from "@/components/safety/ReportDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { lineName, positionLabel, workOf, type Person } from "@/lib/directory";
import { formatCrossingDisplay } from "@/lib/utils";

const TILE = "flex min-h-16 flex-1 flex-col items-center justify-center gap-1.5 rounded-xl bg-muted/60 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Someone's page in the directory: a large photo, ways to reach them, and what they share. */
export function PersonProfile({ person, onClose }: { person: Person; onClose: () => void }) {
  const { user, hasRole } = useAuth();
  const mine = !!user && person.user_id === user.id;
  const linkedin = person.linkedin_url && /^https:\/\//i.test(person.linkedin_url) ? person.linkedin_url : null;
  const reach = ([
    [person.phone && `tel:${person.phone}`, "Call", Phone], [person.phone && `sms:${person.phone}`, "Text", MessageCircle],
    [person.email && `mailto:${person.email}`, "Email", Mail], [linkedin, "LinkedIn", Linkedin],
  ] as [string | null, string, LucideIcon][]).filter(([href]) => href);
  const facts = ([
    ["Committees", person.committees.join(", ")], ["Line", person.line_label ? lineName(person) : null], ["Crossing", formatCrossingDisplay(person)],
    ["Class", person.graduation_year && person.graduation_year >= 1900 ? String(person.graduation_year) : null], ["Degree", person.degree], ["Work", workOf(person)],
    ["Career field", workOf(person) === person.industry ? null : person.industry], ["Location", person.location],
  ] as [string, string | null][]).filter(([, value]) => value);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent hideClose className="sm:max-w-md">
            <div className="relative -mx-6 -mt-6 h-[46dvh] max-h-[26rem] min-h-64 overflow-hidden">
              <Picture person={person} className="h-full w-full text-7xl" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-6 pb-5 pt-20 text-white">
                <DialogTitle className="break-words text-2xl font-bold">{person.full_name}</DialogTitle>
                <DialogDescription className="mt-1 flex items-center gap-1.5 text-base text-white/85">
                  {positionLabel(person) ?? (person.role === "alumni" ? "Alumni" : "Member")}
                  {person.is_featured && <Star className="h-4 w-4 fill-current" aria-label="Featured" />}
                </DialogDescription>
              </div>
              <DialogClose asChild><Button size="icon" aria-label="Close" className="absolute right-4 top-4 rounded-full bg-black/50 text-white hover:bg-black/70"><X className="!size-5" /></Button></DialogClose>
            </div>
            {reach.length > 0 && !mine && (
              <div className="flex gap-2">
                {reach.map(([href, label, Icon]) => (
                  <a key={label} href={href!} className={TILE} {...(label === "LinkedIn" ? { target: "_blank", rel: "noopener noreferrer" } : {})}><Icon className="h-5 w-5 text-brand" aria-hidden="true" />{label}</a>
                ))}
              </div>
            )}
            {mine && <Button variant="secondary" asChild><Link to="/profile"><Pencil />Edit my profile</Link></Button>}
            {person.mentoring && (
              <section className="space-y-3 rounded-2xl bg-muted/50 p-4">
                <h3 className="flex items-center gap-2 font-semibold"><HandHelping className="h-5 w-5 text-brand" aria-hidden="true" />Open to mentoring</h3>
                {person.mentoring_note && <p className="whitespace-pre-line break-words text-sm">{person.mentoring_note}</p>}
                {person.user_id && !mine && <AskMentor person={person}><Button className="w-full">Ask for mentorship</Button></AskMentor>}
              </section>
            )}
            {person.bio && <p className="whitespace-pre-line break-words">{person.bio}</p>}
            {facts.length > 0 && (
              <dl className="divide-y divide-border">
                {facts.map(([name, value]) => <div key={name} className="flex justify-between gap-4 py-3"><dt className="shrink-0 text-muted-foreground">{name}</dt><dd className="min-w-0 break-words text-right">{value}</dd></div>)}
              </dl>
            )}
            {person.user_id && <Achievements userId={person.user_id} />}
            {person.alumni_id && (hasRole("admin") || hasRole("e_board")) && <Button variant="outline" asChild><Link to={`/alumni/${person.alumni_id}`}><Pencil />Edit alumni details</Link></Button>}
            {!mine && (
              <div className="flex gap-2">
                <ReportDialog kind="profile" target={person.key}><Button variant="outline" className="flex-1"><Flag />Report</Button></ReportDialog>
                {person.user_id && <BlockButton userId={person.user_id} name={person.full_name} className="flex-1" />}
              </div>
            )}
      </DialogContent>
    </Dialog>
  );
}
