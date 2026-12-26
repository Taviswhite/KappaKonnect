import { useRef, useState, type ReactNode } from "react";
import { Briefcase, Calendar, ChevronRight, FileText, Search, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { JobDetails } from "@/components/careers/JobDialogs";
import { PersonProfile } from "@/components/members/PersonProfile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useJobs } from "@/lib/careers";
import { positionLabel, useDirectory } from "@/lib/directory";
import { useDocuments } from "@/lib/documents";
import { useEvents } from "@/lib/events";
import { matches } from "@/lib/search";
import { formatIn } from "@/lib/time";

const EACH = 6;

function Group({ title, children }: { title: string; children: ReactNode[] }) {
  if (!children.length) return null;
  return <section className="animate-in fade-in-0 duration-200"><h2 className="pb-1 pt-4 text-sm font-medium text-muted-foreground">{title}</h2><ul className="divide-y divide-border">{children}</ul></section>;
}

function Row({ icon, title, detail, onClick }: { icon: ReactNode; title: string; detail?: string | null; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 py-2 text-left transition-colors hover:bg-muted/50">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-brand [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span>{detail && <span className="block truncate text-sm text-muted-foreground">{detail}</span>}</span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  );
}

/** Finds people, events, documents and jobs the reader can already see. */
export function SearchDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { activeChapter } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState("");
  const [person, setPerson] = useState<string | null>(null);
  const [job, setJob] = useState<string | null>(null);
  const people = useDirectory();
  const events = useEvents();
  const documents = useDocuments();
  const jobs = useJobs();
  const typed = !!term.trim();
  const pick = <T,>(items: T[] | undefined, words: (item: T) => (string | null | undefined)[]) => (typed ? (items ?? []).filter((x) => matches(term, words(x))).slice(0, EACH) : []);
  const found = {
    people: pick(people.data, (p) => [p.full_name, positionLabel(p), ...p.committees, p.current_company, p.industry]),
    events: pick(events.data, (e) => [e.title, e.location, e.description]),
    documents: pick(documents.data?.documents, (d) => [d.name]),
    jobs: pick(jobs.data, (j) => [j.title, j.company, j.location]),
  };
  const none = Object.values(found).every((x) => !x.length);
  const loading = people.isLoading || events.isLoading || documents.isLoading || jobs.isLoading;
  const go = (to: string) => { onClose(); navigate(to); };
  const openPerson = people.data?.find((p) => p.key === person);
  const openJob = jobs.data?.find((j) => j.id === job);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent fullScreen hideClose onOpenAutoFocus={(e) => { e.preventDefault(); input.current?.focus(); }} className="block overflow-y-auto overscroll-contain bg-background">
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Find members, events, documents and jobs</DialogDescription>
        <div className="mx-auto max-w-2xl px-3 pb-10 sm:px-4">
          <div className="sticky top-0 z-10 flex items-center gap-2 bg-background pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input ref={input} type="search" aria-label="Search" placeholder="Members, events, documents, jobs" className="h-12 pl-10" value={term} onChange={(e) => setTerm(e.target.value)} />
            </div>
            <DialogClose asChild><Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label="Close search"><X className="!size-5" /></Button></DialogClose>
          </div>
          {typed && none && <p className="py-8 text-muted-foreground" role="status">{loading ? "Searching…" : "No matches"}</p>}
          <Group title="Members">{found.people.map((p) => <Row key={p.key} icon={<AlumniAvatar alum={p} className="h-10 w-10" />} title={p.full_name} detail={positionLabel(p) ?? (p.role === "alumni" ? "Alumni" : "Member")} onClick={() => setPerson(p.key)} />)}</Group>
          <Group title="Events">{found.events.map((e) => <Row key={e.id} icon={<Calendar />} title={e.title} detail={formatIn(e.start_time, e.timezone ?? activeChapter!.timezone, { month: "short", day: "numeric", year: "numeric" })} onClick={() => go(`/events/${e.id}`)} />)}</Group>
          <Group title="Documents">{found.documents.map((d) => <Row key={d.id} icon={<FileText />} title={d.name} onClick={() => go(`/documents?q=${encodeURIComponent(d.name)}`)} />)}</Group>
          <Group title="Jobs">{found.jobs.map((j) => <Row key={j.id} icon={<Briefcase />} title={j.title} detail={j.company} onClick={() => setJob(j.id)} />)}</Group>
        </div>
        {openPerson && <PersonProfile person={openPerson} onClose={() => setPerson(null)} />}
        {openJob && <JobDetails job={openJob} onClose={() => setJob(null)} />}
      </DialogContent>
    </Dialog>
  );
}
