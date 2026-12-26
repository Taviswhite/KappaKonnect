import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import defaultLogo from "@/assets/app-mark.png";
import { useChapterProfile } from "@/lib/chapter";

function Logo({ className }: { className: string }) {
  const { logo } = useChapterProfile();
  return <span className={`block shrink-0 ${className}`}>{logo !== undefined && <img src={logo ?? defaultLogo} alt="" className="h-full w-full object-contain" />}</span>;
}

/** The chapter at the head of its members. Opens its story, where it is and when it began. */
export function AboutChapter() {
  const { data } = useChapterProfile();
  const [open, setOpen] = useState(false);
  if (!data) return <div className="h-16" />;
  const facts = ([["University", data.university], ["Location", data.location], ["Founded", data.founded_year && String(data.founded_year)]] as [string, string | null][]).filter(([, v]) => v);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`About ${data.name}`} className="flex min-h-16 w-full items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo className="h-14 w-14" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-bold">{data.name}</span>
            {data.university && <span className="block truncate text-sm text-muted-foreground">{data.university}</span>}
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <div className="flex flex-col items-center gap-4 pt-4 text-center">
          <Logo className="h-28 w-28" />
          <DialogTitle className="text-2xl font-bold">{data.name}</DialogTitle>
          <DialogDescription className="sr-only">About the chapter</DialogDescription>
        </div>
        {data.description && <p className="whitespace-pre-line break-words">{data.description}</p>}
        {facts.length > 0 && <dl className="divide-y divide-border">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>}
      </DialogContent>
    </Dialog>
  );
}
