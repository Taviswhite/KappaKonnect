import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { ArrowLeft, Linkedin, Mail, Pencil, Phone, Search, Star } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlumniAvatar } from "@/components/AlumniAvatar";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { lineName, useDirectory, type Person } from "@/lib/directory";
import { formatCrossingDisplay } from "@/lib/utils";

const TEXT = { current_position: "Position", current_company: "Company", industry: "Career field", degree: "Degree", location: "Location", phone: "Phone", linkedin_url: "LinkedIn", bio: "About", mentoring_note: "What they can help with" } as const;
type Values = Record<keyof typeof TEXT, string> & { phone_public: boolean; email_public: boolean; mentoring: boolean; is_featured: boolean };

function EditForm({ person, shares, canFeature, onDone }: { person: Person; shares: boolean; canFeature: boolean; onDone: () => void }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<Values>({
    defaultValues: {
      ...(Object.fromEntries(Object.keys(TEXT).map((k) => [k, person[k as keyof typeof TEXT] ?? ""])) as Record<keyof typeof TEXT, string>),
      phone_public: person.phone_public, email_public: shares, mentoring: person.mentoring, is_featured: person.is_featured,
    },
  });
  const save = handleSubmit(async ({ phone_public, email_public, mentoring, is_featured, ...text }) => {
    const row = Object.fromEntries(Object.entries(text).map(([k, v]) => [k, v.trim() || null]));
    const { error } = await supabase.from("alumni").update({ ...row, phone_public, email_public, mentoring, ...(canFeature ? { is_featured } : {}) }).eq("id", person.alumni_id!);
    if (error) return void toast.error("Could not save the profile");
    await queryClient.invalidateQueries({ queryKey: ["directory"] });
    void queryClient.invalidateQueries({ queryKey: ["alumni-shares"] });
    toast.success("Profile saved");
    onDone();
  });
  const field = (k: Exclude<keyof typeof TEXT, "bio" | "linkedin_url" | "mentoring_note">, type = "text") => (
    <div className="space-y-2"><Label htmlFor={`al-${k}`}>{TEXT[k]}</Label><Input id={`al-${k}`} type={type} maxLength={150} {...register(k)} /></div>
  );
  return (
    <form onSubmit={save} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">{field("current_position")}{field("current_company")}{field("industry")}{field("degree")}{field("location")}{field("phone", "tel")}</div>
      <div className="space-y-2"><Label htmlFor="al-linkedin">LinkedIn</Label>
        <Input id="al-linkedin" type="url" inputMode="url" placeholder="https://" aria-invalid={!!errors.linkedin_url} aria-describedby={errors.linkedin_url ? "al-linkedin-error" : undefined}
          {...register("linkedin_url", { validate: (v) => !v.trim() || /^https:\/\/\S+$/i.test(v.trim()) || "Use a full https:// link" })} />
        {errors.linkedin_url && <p id="al-linkedin-error" role="alert" className="text-sm text-destructive">{errors.linkedin_url.message}</p>}</div>
      <div className="space-y-2"><Label htmlFor="al-bio">About</Label><Textarea id="al-bio" rows={4} maxLength={2000} {...register("bio")} /></div>
      <div className="flex min-h-11 items-center justify-between gap-4"><Label htmlFor="al-public">Show my phone to members</Label><Switch id="al-public" checked={watch("phone_public")} onCheckedChange={(on) => setValue("phone_public", on)} /></div>
      <div className="flex min-h-11 items-center justify-between gap-4"><Label htmlFor="al-email">Show my email to members</Label><Switch id="al-email" checked={watch("email_public")} onCheckedChange={(on) => setValue("email_public", on)} /></div>
      <div className="flex min-h-11 items-center justify-between gap-4"><Label htmlFor="al-mentoring">Open to mentoring</Label><Switch id="al-mentoring" checked={watch("mentoring")} onCheckedChange={(on) => setValue("mentoring", on)} /></div>
      {watch("mentoring") && <div className="space-y-2"><Label htmlFor="al-note">{TEXT.mentoring_note}</Label><Textarea id="al-note" rows={2} maxLength={300} {...register("mentoring_note")} /></div>}
      {canFeature && <div className="flex min-h-11 items-center justify-between gap-4"><Label htmlFor="al-featured">Featured</Label><Switch id="al-featured" checked={watch("is_featured")} onCheckedChange={(on) => setValue("is_featured", on)} /></div>}
      <div className="sheet-footer"><Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Save"}</Button></div>
    </form>
  );
}

const AlumniProfile = () => {
  const { id } = useParams();
  const { user, hasRole } = useAuth();
  const { data: people, isLoading, isError, refetch } = useDirectory();
  const [editing, setEditing] = useState(false);
  // The directory shows an address or not; the form needs the setting behind it.
  const { data: shares } = useQuery({
    queryKey: ["alumni-shares", id],
    enabled: editing,
    queryFn: async () => {
      const { data, error } = await supabase.from("alumni").select("email_public").eq("id", id!).single();
      if (error) throw error;
      return data.email_public;
    },
  });
  const person = people?.find((p) => p.alumni_id === id);
  const leads = hasRole("admin") || hasRole("e_board");
  const back = <Button variant="ghost" className="-ml-3" asChild><Link to="/members?view=alumni"><ArrowLeft />Alumni</Link></Button>;

  if (!person) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-2xl space-y-4">{back}
          {isLoading ? <div className="h-64 animate-pulse rounded-2xl bg-muted/50" role="status" aria-label="Loading" />
            : isError ? <div role="alert" className="flex items-center justify-between"><p className="font-medium">Could not load this profile</p><Button variant="outline" onClick={() => refetch()}>Retry</Button></div>
            : <p className="py-6 text-lg font-semibold">Alumni not found</p>}
        </div>
      </AppLayout>
    );
  }

  const work = [person.current_position, person.current_company].filter(Boolean).join(" at ");
  const linkedin = person.linkedin_url && /^https:\/\//i.test(person.linkedin_url) ? person.linkedin_url : null;
  const facts = ([
    ["Crossing", formatCrossingDisplay(person)], ["Line", person.line_label ? lineName(person) : null], ["Class", person.graduation_year && person.graduation_year >= 1900 ? String(person.graduation_year) : null],
    ["Career field", person.industry], ["Degree", person.degree], ["Location", person.location], ["Email", person.email], ["Phone", person.phone],
  ] as [string, string | null][]).filter(([, v]) => v);

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          {back}
          {(leads || person.user_id === user?.id) && (
            <Dialog open={editing} onOpenChange={setEditing}>
              <DialogTrigger asChild><Button variant="outline"><Pencil />Edit</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Edit profile</DialogTitle><DialogDescription className="sr-only">{person.full_name}</DialogDescription></DialogHeader>
                {shares !== undefined && <EditForm person={person} shares={shares} canFeature={leads} onDone={() => setEditing(false)} />}
              </DialogContent>
            </Dialog>
          )}
        </div>
        <div className="flex flex-col items-center gap-4 text-center">
          <AlumniAvatar alum={person} className="h-32 w-32 text-3xl" />
          <div>
            <h1 className="page-title break-words">{person.full_name}</h1>
            {work && <p className="mt-1 text-muted-foreground">{work}</p>}
            {(person.is_featured || person.is_advisor || person.mentoring) && (
              <p className="mt-2 flex items-center justify-center gap-1.5 text-sm font-medium text-brand">
                {person.is_featured && <Star className="h-4 w-4 fill-current" aria-hidden="true" />}{[person.is_advisor && "Chapter advisor", person.mentoring && "Open to mentoring", person.is_featured && "Featured"].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <div className="flex w-full gap-2">
            {person.email && <Button variant="secondary" className="flex-1" asChild><a href={`mailto:${person.email}`}><Mail />Email</a></Button>}
            {person.phone && <Button variant="secondary" className="flex-1" asChild><a href={`tel:${person.phone}`}><Phone />Call</a></Button>}
            <Button variant="secondary" className="flex-1" asChild>
              {linkedin ? <a href={linkedin} target="_blank" rel="noopener noreferrer"><Linkedin />LinkedIn</a>
                : <a href={`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(person.full_name)}`} target="_blank" rel="noopener noreferrer"><Search />Find on LinkedIn</a>}
            </Button>
          </div>
        </div>
        {person.bio && <p className="whitespace-pre-line break-words">{person.bio}</p>}
        {person.mentoring && person.mentoring_note && <p className="panel whitespace-pre-line break-words p-4"><span className="mb-1 block font-semibold">Can help with</span>{person.mentoring_note}</p>}
        {facts.length > 0 && (
          <dl className="panel divide-y divide-border px-4">
            {facts.map(([name, value]) => <div key={name} className="flex justify-between gap-4 py-3"><dt className="shrink-0 text-muted-foreground">{name}</dt><dd className="min-w-0 break-words text-right">{value}</dd></div>)}
          </dl>
        )}
      </div>
    </AppLayout>
  );
};

export default AlumniProfile;
