import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import defaultLogo from "@/assets/app-mark.png";
import { useChapterProfile } from "@/lib/chapter";

/** The chapter's own page: logo, story and where it is. */
export function AboutChapter({ onClose }: { onClose: () => void }) {
  const { data, logo } = useChapterProfile();
  if (!data) return null;
  const facts = ([["University", data.university], ["Location", data.location], ["Founded", data.founded_year && String(data.founded_year)]] as [string, string | null][]).filter(([, v]) => v);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <div className="flex flex-col items-center gap-4 pt-4 text-center">
          <div className="h-28 w-28">{logo !== undefined && <img src={logo ?? defaultLogo} alt="" className="h-full w-full object-contain" />}</div>
          <DialogTitle className="text-2xl font-bold">{data.name}</DialogTitle>
          <DialogDescription className="sr-only">About the chapter</DialogDescription>
        </div>
        {data.description && <p className="whitespace-pre-line break-words">{data.description}</p>}
        {facts.length > 0 && <dl className="divide-y divide-border">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>}
      </DialogContent>
    </Dialog>
  );
}
