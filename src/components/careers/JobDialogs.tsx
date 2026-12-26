import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { ExternalLink, Flag } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ReportDialog } from "@/components/safety/ReportDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { personById, useDirectory } from "@/lib/directory";
import { JOB_KINDS, dayLabel, today, type Job } from "@/lib/careers";
import { useCan } from "@/lib/permissions";

interface Values { title: string; company: string; kind: string; location: string; link: string; description: string; closes_on: string }

function JobForm({ job, onDone }: { job?: Job; onDone: () => void }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({
    defaultValues: { title: job?.title ?? "", company: job?.company ?? "", kind: job?.kind ?? "full_time", location: job?.location ?? "", link: job?.link ?? "", description: job?.description ?? "", closes_on: job?.closes_on ?? today(30) },
  });
  const save = handleSubmit(async (v) => {
    const row = { title: v.title.trim(), company: v.company.trim(), kind: v.kind, location: v.location.trim() || null, link: v.link.trim() || null, description: v.description.trim() || null, closes_on: v.closes_on };
    const { error } = job ? await supabase.from("job_posts").update(row).eq("id", job.id) : await supabase.from("job_posts").insert({ ...row, chapter_id: activeChapterId() });
    if (error) return void toast.error("Could not save the job");
    await queryClient.invalidateQueries({ queryKey: ["jobs"] });
    toast.success(job ? "Job saved" : "Job shared");
    onDone();
  });
  const field = (name: keyof Values, label: string, input: ReactNode) => (
    <div className="space-y-2"><Label htmlFor={`job-${name}`}>{label}</Label>{input}{errors[name] && <p id={`job-${name}-error`} role="alert" className="text-sm text-destructive">{errors[name]?.message}</p>}</div>
  );
  const aria = (name: keyof Values) => ({ id: `job-${name}`, "aria-invalid": !!errors[name], "aria-describedby": errors[name] ? `job-${name}-error` : undefined });
  return (
    <form onSubmit={save} noValidate className="space-y-5">
      {field("title", "Job title", <Input {...aria("title")} maxLength={150} {...register("title", { validate: (v) => !!v.trim() || "Enter a job title" })} />)}
      {field("company", "Company", <Input {...aria("company")} maxLength={150} {...register("company", { validate: (v) => !!v.trim() || "Enter a company" })} />)}
      <div className="grid gap-5 sm:grid-cols-2">
        {field("kind", "Type", <select {...aria("kind")} className="field" {...register("kind")}>{Object.entries(JOB_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>)}
        {field("location", "Location", <Input {...aria("location")} maxLength={150} {...register("location")} />)}
      </div>
      {field("link", "Link to apply", <Input {...aria("link")} type="url" inputMode="url" placeholder="https://" {...register("link", { validate: (v) => !v.trim() || /^https:\/\/\S+$/i.test(v.trim()) || "Use a full https:// link" })} />)}
      {field("description", "Details", <Textarea {...aria("description")} rows={4} maxLength={3000} {...register("description")} />)}
      {field("closes_on", "Show until", <Input {...aria("closes_on")} type="date" min={today()} max={today(180)} {...register("closes_on", { validate: (v) => (v >= today() && v <= today(180)) || "Choose a date in the next six months" })} />)}
      <div className="sheet-footer"><Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Saving…" : job ? "Save" : "Share job"}</Button></div>
    </form>
  );
}

export function JobDialog({ children, job }: { children: ReactNode; job?: Job }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{job ? "Edit job" : "Share a job"}</DialogTitle><DialogDescription className="sr-only">Job details</DialogDescription></DialogHeader>
        <JobForm job={job} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function JobDetails({ job, onClose }: { job: Job; onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const leads = useCan("manage_announcements");
  const { data: people = [] } = useDirectory();
  const mine = job.created_by === user?.id;
  const remove = async () => {
    const { data, error } = await supabase.from("job_posts").delete().eq("id", job.id).select("id");
    if (error || !data.length) return void toast.error("Could not delete the job");
    onClose();
    await queryClient.invalidateQueries({ queryKey: ["jobs"] });
  };
  const facts = ([["Type", JOB_KINDS[job.kind as keyof typeof JOB_KINDS]], ["Location", job.location], ["Shared by", personById(people, job.created_by)?.full_name], ["Open until", dayLabel(job.closes_on)]] as [string, string | null | undefined][]).filter(([, v]) => v);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle className="break-words">{job.title}</DialogTitle><DialogDescription className="text-base">{job.company}</DialogDescription></DialogHeader>
        {job.description && <p className="whitespace-pre-line break-words">{job.description}</p>}
        <dl className="divide-y divide-border">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
        {job.link && <Button size="lg" asChild><a href={job.link} target="_blank" rel="noopener noreferrer"><ExternalLink />Apply</a></Button>}
        {!mine && <ReportDialog kind="job" target={job.id}><Button variant="outline"><Flag />Report</Button></ReportDialog>}
        {(mine || leads) && (
          <div className="flex gap-2">
            {mine && <JobDialog job={job}><Button variant="outline" className="flex-1">Edit</Button></JobDialog>}
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="outline" className="flex-1 text-destructive">Delete</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader><AlertDialogTitle>Delete this job?</AlertDialogTitle><AlertDialogDescription>This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
