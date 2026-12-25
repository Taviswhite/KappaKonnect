import { useState } from "react";
import { ChevronRight, HandHelping, Plus } from "lucide-react";
import { JobDetails, JobDialog } from "@/components/careers/JobDialogs";
import { OfferMentoring } from "@/components/careers/MentorDialogs";
import { HomeList } from "@/components/dashboard/HomeSection";
import { AppLayout } from "@/components/layout/AppLayout";
import { LeaderCard } from "@/components/members/Leadership";
import { PersonProfile } from "@/components/members/PersonProfile";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { JOB_KINDS, useJobs } from "@/lib/careers";
import { useDirectory, workOf } from "@/lib/directory";

/** Mentors and jobs, shared by alumni and members with their chapter. */
const Careers = () => {
  const { user } = useAuth();
  const { data: people, isLoading } = useDirectory();
  const jobs = useJobs();
  const [person, setPerson] = useState<string | null>(null);
  const [job, setJob] = useState<string | null>(null);
  const mentors = (people ?? []).filter((p) => p.mentoring);
  const offering = mentors.some((p) => p.user_id === user?.id);
  const openPerson = people?.find((p) => p.key === person);
  const openJob = jobs.data?.find((j) => j.id === job);

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-8">
        <h1 className="page-title">Careers</h1>
        <section className="space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h2 className="section-title">Mentors</h2>
            <OfferMentoring><Button variant="secondary"><HandHelping />{offering ? "Edit my offer" : "Offer to mentor"}</Button></OfferMentoring>
          </div>
          {isLoading ? <div className="h-44 animate-pulse rounded-2xl bg-muted/50" role="status" aria-label="Loading" />
            : !mentors.length ? <p className="py-2 text-muted-foreground">No mentors yet</p> : (
              <ul className="-mx-3 flex gap-3 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
                {mentors.map((p) => <li key={p.key} className="w-36 shrink-0 sm:w-40"><LeaderCard office={p.mentoring_note || workOf(p)} person={p} onOpen={(x) => setPerson(x.key)} /></li>)}
              </ul>
            )}
        </section>
        <section className="space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h2 className="section-title">Jobs</h2>
            <JobDialog><Button><Plus />Share a job</Button></JobDialog>
          </div>
          <HomeList boxed items={jobs.data} isLoading={jobs.isLoading} isError={jobs.isError} onRetry={jobs.refetch} empty="No jobs shared yet">
            {(j) => (
              <button type="button" onClick={() => setJob(j.id)} className="flex min-h-16 w-full items-center gap-3 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold">{j.title}</span>
                  <span className="block truncate text-sm text-muted-foreground">{[j.company, JOB_KINDS[j.kind as keyof typeof JOB_KINDS], j.location].filter(Boolean).join(" · ")}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            )}
          </HomeList>
        </section>
      </div>
      {openPerson && <PersonProfile key={openPerson.key} person={openPerson} onClose={() => setPerson(null)} />}
      {openJob && <JobDetails job={openJob} onClose={() => setJob(null)} />}
    </AppLayout>
  );
};

export default Careers;
