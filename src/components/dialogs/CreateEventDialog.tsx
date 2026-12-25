import { activeChapterId } from "@/lib/active-chapter";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calendar } from "lucide-react";
import { EVENT_TYPES, type EventType, localInputToIso, useCanCreateEvents } from "@/lib/events";

const eventSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(150, "Title must be 150 characters or fewer"),
    description: z.string().max(2000, "Description must be 2000 characters or fewer").optional(),
    location: z.string().max(200, "Location must be 200 characters or fewer").optional(),
    start_time: z.string().min(1, "Start time is required"),
    end_time: z.string().optional(),
    event_type: z.enum(EVENT_TYPES),
    meeting_link: z
      .string()
      .trim()
      .refine((v) => v === "" || /^https:\/\/\S+$/i.test(v), "Use a full https:// link")
      .optional(),
  })
  .refine((d) => !Number.isNaN(Date.parse(d.start_time)), { message: "Enter a valid start time", path: ["start_time"] })
  .refine((d) => !d.end_time || Date.parse(d.end_time) >= Date.parse(d.start_time), {
    message: "End time must be after the start time",
    path: ["end_time"],
  });

type EventFormData = z.infer<typeof eventSchema>;

interface CreateEventDialogProps {
  children: React.ReactNode;
  defaultType?: EventType;
  /** Pre-fill the start time (e.g. the day selected on a calendar). */
  defaultStart?: Date;
}

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CreateEventDialog({ children, defaultType = "meeting", defaultStart }: CreateEventDialogProps) {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const canCreate = useCanCreateEvents();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setValue,
    watch,
    reset,
  } = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    defaultValues: { event_type: defaultType },
  });

  // Event creation is limited to officers and committee chairs by RLS; hide
  // the entry point instead of letting members hit a permission error.
  if (!canCreate) return null;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      const start = defaultStart ? new Date(defaultStart) : new Date();
      if (defaultStart) start.setHours(18, 0, 0, 0);
      reset({ event_type: defaultType, start_time: toLocalInputValue(start), title: "", meeting_link: "" });
    }
  };

  const onSubmit = async (data: EventFormData) => {
    if (!user) {
      toast.error("You must be logged in to create events");
      return;
    }

    const { error } = await supabase.from("events").insert({
      chapter_id: activeChapterId(),
      title: data.title.trim(),
      description: data.description?.trim() || null,
      location: data.location?.trim() || null,
      start_time: localInputToIso(data.start_time),
      end_time: data.end_time ? localInputToIso(data.end_time) : null,
      event_type: data.event_type,
      created_by: user.id,
      meeting_link: data.meeting_link || null,
    });

    if (error) {
      console.error("Error creating event:", error.message);
      toast.error(
        error.code === "42501"
          ? "You don't have permission to create events."
          : "Failed to create event. Please try again.",
      );
      return;
    }

    toast.success("Event created successfully!");
    for (const key of [
      "all-events",
      "meetings",
      "upcoming-events-count",
      "next-event",
      "upcoming-events-attendance",
      "alumni-events",
    ]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5" aria-hidden="true" />
            Create New Event
          </DialogTitle>
          <DialogDescription>Times use your device's time zone.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="event_title">Event Title *</Label>
            <Input
              id="event_title"
              {...register("title")}
              placeholder="Chapter Meeting"
              maxLength={150}
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? "event_title_error" : undefined}
              className={errors.title ? "border-destructive" : ""}
            />
            {errors.title && (
              <p id="event_title_error" className="text-sm text-destructive">
                {errors.title.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="event_type">Event Type *</Label>
            <Select value={watch("event_type")} onValueChange={(value) => setValue("event_type", value as EventType)}>
              <SelectTrigger id="event_type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EVENT_TYPES.map((t) => (
                  <SelectItem key={t} value={t} className="capitalize">
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="event_description">Description</Label>
            <Textarea id="event_description" {...register("description")} placeholder="Event details..." rows={3} maxLength={2000} />
            {errors.description && <p className="text-sm text-destructive">{errors.description.message}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="event_location">Location</Label>
            <Input id="event_location" {...register("location")} placeholder="Chapter House or Virtual" maxLength={200} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="event_meeting_link">Meeting Link (Optional)</Label>
            <Input
              id="event_meeting_link"
              type="url"
              inputMode="url"
              {...register("meeting_link")}
              placeholder="https://zoom.us/j/..."
              aria-invalid={!!errors.meeting_link}
            />
            {errors.meeting_link && <p className="text-sm text-destructive">{errors.meeting_link.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="event_start">Start Time *</Label>
              <Input
                id="event_start"
                type="datetime-local"
                {...register("start_time")}
                aria-invalid={!!errors.start_time}
                className={errors.start_time ? "border-destructive" : ""}
              />
              {errors.start_time && <p className="text-sm text-destructive">{errors.start_time.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="event_end">End Time</Label>
              <Input
                id="event_end"
                type="datetime-local"
                {...register("end_time")}
                aria-invalid={!!errors.end_time}
                className={errors.end_time ? "border-destructive" : ""}
              />
              {errors.end_time && <p className="text-sm text-destructive">{errors.end_time.message}</p>}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="hero" disabled={isSubmitting}>
              {isSubmitting ? "Creating..." : "Create Event"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
