import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import defaultLogo from "@/assets/app-mark.png";
import { useChapterProfile } from "@/lib/chapter";

function Logo({ className }: { className: string }) {
  const { logo } = useChapterProfile();
  return <span className={`block shrink-0 ${className}`}>{logo !== undefined && <img src={logo ?? defaultLogo} alt="" className="h-full w-full object-contain" />}</span>;
}

/** The chapter's logo, at the head of its members. Opens its story, where it is and when it began. */
export function AboutChapter() {
  const { data } = useChapterProfile();
  const [open, setOpen] = useState(false);
  if (!data) return <div className="h-[6.5rem]" />;
  const facts = ([["University", data.university], ["Location", data.location], ["Founded", data.founded_year && String(data.founded_year)]] as [string, string | null][]).filter(([, v]) => v);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`About ${data.name}`} className="mx-auto block rounded-2xl p-1 transition-opacity active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo className="h-24 w-24" />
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
