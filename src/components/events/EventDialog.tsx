import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, MapPin, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { currentPosition } from "@/lib/checkin";
import { CATEGORIES, MEETING_TYPES, isMeeting, useCanCreateEvents, type ChapterEvent } from "@/lib/events";
import { removeImages, uploadImage, useImageUrls } from "@/lib/media";
import { deviceTimeZone, timeZones, toZonedInput, zonedInputToIso } from "@/lib/time";
import { cn } from "@/lib/utils";

interface FormValues {
  kind: string;
  title: string;
  description: string;
  location: string;
  meeting_link: string;
  start: string;
  end: string;
  timezone: string;
  audience: string;
  committee_id: string;
  attendance_required: boolean;
  guest_access: string;
  guest_email: string;
  guest_organization: string;
  opens: string;
  closes: string;
  radius: string;
}
type Place = { lat: number; lng: number } | null;

const selectClass =
  "h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";

function initialValues(event: ChapterEvent | undefined, zone: string, start?: Date): FormValues {
  const at = (iso: string | null) => (iso ? toZonedInput(iso, zone) : "");
  const day = start ?? new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    kind: !event ? "meeting:general" : isMeeting(event)
      ? `meeting:${event.meeting_type ?? (event.event_type === "executive" ? "e_board" : event.event_type === "committee" ? "committee" : "general")}`
      : `event:${event.event_type && event.event_type in CATEGORIES ? event.event_type : "other"}`,
    title: event?.title ?? "",
    description: event?.description ?? "",
    location: event?.location ?? "",
    meeting_link: event?.meeting_link ?? "",
    start: event ? at(event.start_time) : `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}T18:00`,
    end: at(event?.end_time ?? null),
    timezone: zone,
    audience: event?.audience ?? "all",
    committee_id: event?.committee_id ?? "",
    attendance_required: event?.attendance_required ?? true,
    guest_access: event?.guest_access ?? "members",
    guest_email: event?.guest_email ?? "optional",
    guest_organization: event?.guest_organization ?? "off",
    opens: at(event?.checkin_opens_at ?? null),
    closes: at(event?.checkin_closes_at ?? null),
    radius: String(event?.checkin_radius_m ?? 200),
  };
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

function ImageField({ label, file, existing, onFile, onClear }: {
  label: string; file: File | null; existing?: string; onFile: (f: File) => void; onClear: () => void;
}) {
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-md border border-input pl-3">
      {existing && !file && <img src={existing} alt="" className="my-1 h-12 w-12 rounded object-cover" />}
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
        <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{file ? file.name : existing ? `Replace ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={label}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </label>
      {(file || existing) && (
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Remove ${label.toLowerCase()}`} onClick={onClear}>
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

function EventForm({ event, defaultStart, onDone }: { event?: ChapterEvent; defaultStart?: Date; onDone: () => void }) {
  const { user, activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [images, setImages] = useState<Record<"flyer" | "cover", File | null | undefined>>({ flyer: undefined, cover: undefined });
  const [place, setPlace] = useState<Place>(event?.checkin_lat != null ? { lat: event.checkin_lat, lng: event.checkin_lng! } : null);
  const imageUrl = useImageUrls([event?.flyer_path ?? null, event?.cover_path ?? null]);
  const zone = event?.timezone ?? activeChapter?.timezone ?? deviceTimeZone();
  const { register, handleSubmit, watch, setValue, setError, formState: { errors, isSubmitting } } = useForm<FormValues>({
    defaultValues: initialValues(event, zone, defaultStart),
  });
  const { data: committees = [] } = useQuery({
    queryKey: ["committees"],
    queryFn: async () => {
      const { data, error } = await supabase.from("committees").select("id, name").eq("chapter_id", activeChapterId()).order("name");
      if (error) throw error;
      return data;
    },
  });
  const kind = watch("kind");
  const audience = watch("audience");
  const guests = watch("guest_access");

  const chooseKind = (value: string) => {
    setValue("kind", value);
    if (value === "meeting:e_board") setValue("audience", "e_board");
    else if (value === "meeting:committee" && committees.length) setValue("audience", "committee");
    else setValue("audience", "all");
  };

  const save = handleSubmit(async (v) => {
    const instant = (field: "start" | "end" | "opens" | "closes") => {
      if (!v[field]) return null;
      try {
        return zonedInputToIso(v[field], v.timezone);
      } catch (e) {
        setError(field, { message: (e as Error).message });
        throw e;
      }
    };
    let times;
    try {
      times = { start: instant("start")!, end: instant("end"), opens: instant("opens"), closes: instant("closes") };
    } catch {
      return;
    }
    if (times.end && times.end < times.start) return setError("end", { message: "The end must be after the start" });
    if (times.opens && times.closes && times.closes <= times.opens) return setError("closes", { message: "Check-in must close after it opens" });
    if (v.audience === "committee" && !v.committee_id) return setError("committee_id", { message: "Choose a committee" });

    const [group, type] = v.kind.split(":");
    const uploaded: string[] = [];
    try {
      const imagePath = async (which: "flyer" | "cover") => {
        const file = images[which];
        if (file === undefined) return event?.[`${which}_path`] ?? null;
        if (file === null) return null;
        const path = await uploadImage(file, user!.id);
        uploaded.push(path);
        return path;
      };
      const row = {
        title: v.title.trim(),
        description: v.description.trim() || null,
        location: v.location.trim() || null,
        meeting_link: v.meeting_link.trim() || null,
        start_time: times.start,
        end_time: times.end,
        timezone: v.timezone,
        event_type: group === "meeting" ? "meeting" : type,
        meeting_type: group === "meeting" ? type : null,
        audience: v.audience,
        committee_id: v.audience === "committee" ? v.committee_id : null,
        attendance_required: v.attendance_required,
        guest_access: v.guest_access,
        guest_email: v.guest_email,
        guest_organization: v.guest_organization,
        checkin_opens_at: times.opens,
        checkin_closes_at: times.closes,
        checkin_lat: place?.lat ?? null,
        checkin_lng: place?.lng ?? null,
        checkin_radius_m: place ? Number(v.radius) : null,
        flyer_path: await imagePath("flyer"),
        cover_path: await imagePath("cover"),
      };
      const { data, error } = event
        ? await supabase.from("events").update(row).eq("id", event.id).select("id").single()
        : await supabase.from("events").insert({ ...row, chapter_id: activeChapterId(), created_by: user!.id }).select("id").single();
      if (error) throw new Error(error.code === "42501" ? "You don't have permission to save this event" : "Could not save the event");

      const replaced = event ? [event.flyer_path, event.cover_path].filter((p): p is string => !!p && p !== row.flyer_path && p !== row.cover_path) : [];
      if (replaced.length) void removeImages(replaced);
      await queryClient.invalidateQueries();
      toast.success(event ? "Event saved" : "Event created");
      onDone();
      if (!event) navigate(`/events/${data.id}`);
    } catch (e) {
      if (uploaded.length) void removeImages(uploaded);
      toast.error((e as Error).message);
    }
  });

  const aria = (field: keyof FormValues) => ({ id: field, "aria-invalid": !!errors[field], "aria-describedby": errors[field] ? `${field}-error` : undefined });

  return (
    <form onSubmit={save} noValidate className="space-y-5">
      <Field id="kind" label="Type">
        <select id="kind" className={selectClass} value={kind} onChange={(e) => chooseKind(e.target.value)}>
          <optgroup label="Meetings">
            {Object.entries(MEETING_TYPES).map(([k, label]) => <option key={k} value={`meeting:${k}`}>{label}</option>)}
          </optgroup>
          <optgroup label="Chapter events">
            {Object.entries(CATEGORIES).map(([k, label]) => <option key={k} value={`event:${k}`}>{label}</option>)}
          </optgroup>
        </select>
      </Field>
      <Field id="title" label="Name" error={errors.title?.message}>
        <Input {...aria("title")} maxLength={150} {...register("title", { validate: (v) => !!v.trim() || "Enter a name" })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="start" label="Starts" error={errors.start?.message}>
          <Input {...aria("start")} type="datetime-local" className="h-11" {...register("start", { required: "Enter a start time" })} />
        </Field>
        <Field id="end" label="Ends" error={errors.end?.message}>
          <Input {...aria("end")} type="datetime-local" className="h-11" {...register("end")} />
        </Field>
      </div>
      <Field id="timezone" label="Time zone">
        <select id="timezone" className={selectClass} {...register("timezone")}>
          {[...new Set([zone, ...timeZones()])].map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
        </select>
      </Field>
      <Field id="location" label="Location"><Input id="location" maxLength={200} {...register("location")} /></Field>
      <Field id="meeting_link" label="Online link" error={errors.meeting_link?.message}>
        <Input {...aria("meeting_link")} type="url" inputMode="url" placeholder="https://"
          {...register("meeting_link", { validate: (v) => !v.trim() || /^https:\/\/\S+$/i.test(v.trim()) || "Use a full https:// link" })} />
      </Field>
      <Field id="description" label="Details"><Textarea id="description" rows={4} maxLength={2000} {...register("description")} /></Field>

      <div className="grid gap-3 sm:grid-cols-2">
        {(["flyer", "cover"] as const).map((which) => (
          <ImageField key={which} label={which === "flyer" ? "Flyer" : "Cover"} file={images[which] ?? null}
            existing={images[which] === null ? undefined : imageUrl(event?.[`${which}_path`] ?? null)}
            onFile={(f) => setImages((i) => ({ ...i, [which]: f }))} onClear={() => setImages((i) => ({ ...i, [which]: null }))} />
        ))}
      </div>

      <Field id="audience" label="Who it is for">
        <select id="audience" className={selectClass} {...register("audience")}>
          <option value="all">Everyone in the chapter</option>
          <option value="e_board">E-Board</option>
          {committees.length > 0 && <option value="committee">A committee</option>}
        </select>
      </Field>
      {audience === "committee" && (
        <Field id="committee_id" label="Committee" error={errors.committee_id?.message}>
          <select {...aria("committee_id")} className={selectClass} {...register("committee_id")}>
            <option value="">Choose</option>
            {committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
      )}
      <div className="flex min-h-11 items-center justify-between gap-4">
        <Label htmlFor="attendance_required">Counts toward attendance</Label>
        <Switch id="attendance_required" checked={watch("attendance_required")} onCheckedChange={(on) => setValue("attendance_required", on)} />
      </div>

      <Field id="guest_access" label="Guests">
        <select id="guest_access" className={selectClass} {...register("guest_access")}>
          <option value="members">Members only</option>
          <option value="invited">Members and invited guests</option>
          <option value="public">Open to the public</option>
        </select>
      </Field>
      {guests !== "members" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {guests === "public" && (
            <Field id="guest_email" label="Guest email">
              <select id="guest_email" className={selectClass} {...register("guest_email")}>
                <option value="off">Do not ask</option><option value="optional">Optional</option><option value="required">Required</option>
              </select>
            </Field>
          )}
          <Field id="guest_organization" label="Guest organization">
            <select id="guest_organization" className={selectClass} {...register("guest_organization")}>
              <option value="off">Do not ask</option><option value="optional">Optional</option><option value="required">Required</option>
            </select>
          </Field>
        </div>
      )}

      <details className="rounded-md border border-border">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">Check-in times and location</summary>
        <div className="space-y-4 border-t border-border p-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="opens" label="Opens" error={errors.opens?.message}><Input {...aria("opens")} type="datetime-local" className="h-11" {...register("opens")} /></Field>
            <Field id="closes" label="Closes" error={errors.closes?.message}><Input {...aria("closes")} type="datetime-local" className="h-11" {...register("closes")} /></Field>
          </div>
          <p className="text-sm text-muted-foreground">Left blank, check-in runs from 30 minutes before the start until 15 minutes after the end.</p>
          {place ? (
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Field id="radius" label="Must be within">
                  <select id="radius" className={selectClass} {...register("radius")}>
                    {[50, 100, 200, 500, 1000].map((m) => <option key={m} value={m}>{m} meters of the saved location</option>)}
                  </select>
                </Field>
              </div>
              <Button type="button" variant="outline" className="h-11" onClick={() => setPlace(null)}>Remove</Button>
            </div>
          ) : (
            <Button type="button" variant="outline" className="h-11 w-full" onClick={() =>
              currentPosition().then((p) => setPlace({ lat: p._lat, lng: p._lng })).catch(() => toast.error("Location is turned off for this app"))}>
              <MapPin className="mr-2 h-4 w-4" />Also require being where I am now
            </Button>
          )}
        </div>
      </details>

      <div className="sticky -bottom-6 -mx-6 -mb-6 flex gap-3 border-t border-border bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <Button type="button" variant="outline" className="h-11 flex-1" onClick={onDone}>Cancel</Button>
        <Button type="submit" className="h-11 flex-1 bg-crimson text-crimson-foreground hover:bg-crimson/90" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : event ? "Save" : "Create"}
        </Button>
      </div>
    </form>
  );
}

export function EventDialog({ children, event, defaultStart }: { children: ReactNode; event?: ChapterEvent; defaultStart?: Date }) {
  const [open, setOpen] = useState(false);
  const canCreate = useCanCreateEvents();
  if (!event && !canCreate) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className={cn("max-h-[100dvh] overflow-y-auto sm:max-h-[90vh] sm:max-w-xl")}>
        <DialogHeader>
          <DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle>
          <DialogDescription className="sr-only">Event details</DialogDescription>
        </DialogHeader>
        <EventForm event={event} defaultStart={defaultStart} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
