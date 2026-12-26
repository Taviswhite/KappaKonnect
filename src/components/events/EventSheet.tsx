import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Clock, MapPin, Pencil, QrCode, Video, X } from "lucide-react";
import { toast } from "sonner";
import { CheckInCode } from "@/components/events/CheckInCode";
import { EventDialog } from "@/components/events/EventDialog";
import { Guests, Roster } from "@/components/events/EventPeople";
import { EventOrganizers } from "@/components/events/EventOrganizers";
import { EventGallery } from "@/components/events/EventGallery";
import { EventTasks } from "@/components/tasks/EventTasks";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LinkedText } from "@/components/ui/linked-text";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { activeChapterId } from "@/lib/active-chapter";
import { checkInWindowOpen, hasEnded, kindLabel } from "@/lib/events";
import { removeImages, useImageUrls } from "@/lib/media";
import { deviceTimeZone, formatIn, formatRange, zoneLabel } from "@/lib/time";
import { cn } from "@/lib/utils";

const ROUND = "rounded-full bg-black/50 text-white hover:bg-black/70";
const RSVPS = [["going", "Going"], ["maybe", "Maybe"], ["not_going", "Can't go"]] as const;

/** One event, opened over whatever is behind it like a member's profile. */
export function EventSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { user, activeChapter } = useAuth();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<"cancel" | "delete" | null>(null);

  const { data: event, isLoading, isError, refetch } = useQuery({
    queryKey: ["event", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("*").eq("id", id).eq("chapter_id", activeChapterId()).maybeSingle();
      // A malformed id is simply not an event.
      if (error && error.code !== "22P02") throw error;
      return data;
    },
  });
  const { data: canManage = false } = useQuery({
    queryKey: ["can-manage-event", id, user?.id],
    enabled: !!event,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("can_manage_event", { _event_id: id });
      if (error) throw error;
      return data;
    },
  });
  const { data: rsvps = [] } = useQuery({
    queryKey: ["event-rsvps", id],
    enabled: !!event,
    queryFn: async () => {
      const { data, error } = await supabase.from("rsvps").select("user_id, status").eq("event_id", id);
      if (error) throw error;
      return data;
    },
  });
  const { data: mine } = useQuery({
    queryKey: ["my-attendance", id, user?.id],
    enabled: !!event && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("attendance").select("status, method, checked_in_at").eq("event_id", id).eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const imageUrl = useImageUrls([event?.flyer_path ?? null, event?.cover_path ?? null]);

  const myRsvp = rsvps.find((r) => r.user_id === user?.id)?.status;
  const rsvp = useMutation({
    mutationFn: async (status: string) => {
      const { error } = status === myRsvp
        ? await supabase.from("rsvps").delete().eq("event_id", id).eq("user_id", user!.id)
        : await supabase.from("rsvps").upsert({ event_id: id, user_id: user!.id, status }, { onConflict: "user_id,event_id" });
      if (error) throw error;
    },
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: ["event-rsvps", id] }), queryClient.invalidateQueries({ queryKey: ["my-rsvps"] })]),
    onError: () => toast.error("Could not save your RSVP"),
  });

  if (!event) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader><DialogTitle>{isLoading ? "Event" : isError ? "Could not load this event" : "Event not found"}</DialogTitle><DialogDescription className="sr-only">Event details</DialogDescription></DialogHeader>
          {isLoading ? <div className="h-64 animate-pulse rounded-xl bg-muted/50" role="status" aria-label="Loading" /> : isError && <Button variant="outline" onClick={() => refetch()}>Retry</Button>}
        </DialogContent>
      </Dialog>
    );
  }

  const zone = event.timezone ?? activeChapter!.timezone;
  const localZone = deviceTimeZone();
  const cover = imageUrl(event.cover_path ?? event.flyer_path);
  const flyer = imageUrl(event.flyer_path);
  const cancelled = event.status === "cancelled";
  const ended = hasEnded(event);
  const going = rsvps.filter((r) => r.status === "going").length;
  const differs = zoneLabel(event.start_time, zone) !== zoneLabel(event.start_time, localZone);

  const act = async () => {
    const what = confirm;
    setConfirm(null);
    if (what === "delete") {
      const { data, error } = await supabase.from("events").delete().eq("id", id).select("id");
      if (error || !data.length) return void toast.error("Could not delete the event");
      const images = [event.flyer_path, event.cover_path].filter((p): p is string => !!p);
      if (images.length) void removeImages(images);
      onClose();
    } else {
      const { error } = await supabase.from("events").update({ status: cancelled ? "scheduled" : "cancelled" }).eq("id", id);
      if (error) return void toast.error("Could not update the event");
    }
    await queryClient.invalidateQueries();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent hideClose className="sm:max-w-xl">
        <div className="relative -mx-6 -mt-6 h-[38dvh] max-h-[22rem] min-h-56 overflow-hidden bg-crimson">
          {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : (
            <p aria-hidden="true" className="flex h-full flex-col items-center justify-center pb-16 text-crimson-foreground">
              <span className="text-lg font-semibold uppercase tracking-widest">{formatIn(event.start_time, zone, { month: "short" })}</span>
              <span className="text-7xl font-bold leading-none">{formatIn(event.start_time, zone, { day: "numeric" })}</span>
            </p>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-6 pb-5 pt-20 text-white">
            <DialogTitle className={cn("break-words text-2xl font-bold", cancelled && "line-through")}>{event.title}</DialogTitle>
            <DialogDescription className="mt-1 text-base text-white/85">{cancelled ? "Cancelled" : kindLabel(event)}</DialogDescription>
          </div>
          {cover && (
            <Dialog>
              <DialogTrigger asChild><button type="button" aria-label={flyer ? "Open flyer" : "Open cover"} className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white" /></DialogTrigger>
              <DialogContent fullScreen className="bg-black text-white">
                <DialogTitle className="sr-only">{event.title}</DialogTitle>
                <DialogDescription className="sr-only">Event image</DialogDescription>
                <img src={flyer ?? cover} alt={`Flyer for ${event.title}`} className="h-[100dvh] w-full object-contain" />
              </DialogContent>
            </Dialog>
          )}
          <div className="absolute right-4 top-4 flex gap-2">
            {canManage && <EventDialog event={event}><Button size="icon" aria-label="Edit event" className={ROUND}><Pencil /></Button></EventDialog>}
            <DialogClose asChild><Button size="icon" aria-label="Close" className={ROUND}><X className="!size-5" /></Button></DialogClose>
          </div>
        </div>

        <div className="space-y-3">
          <ul className="space-y-2">
            <li className="flex gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{formatRange(event.start_time, event.end_time, zone)}
                {differs && <span className="block text-sm text-muted-foreground">{formatRange(event.start_time, event.end_time, localZone)}, your time</span>}</span>
            </li>
            {event.location && <li className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />{event.location}</li>}
            {event.meeting_link && /^https:\/\//i.test(event.meeting_link) && (
              <li className="flex gap-3"><Video className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <a href={event.meeting_link} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">Join online</a></li>
            )}
          </ul>
          {event.description && <p className="whitespace-pre-line [overflow-wrap:anywhere]"><LinkedText>{event.description}</LinkedText></p>}
        </div>

        {mine ? (
          <p className="flex min-h-11 items-center gap-2 border-y border-border py-3 font-medium">
            <Check className="h-5 w-5 text-foreground" aria-hidden="true" />
            {mine.status === "excused" ? "Excused" : mine.method === "manual" ? "Marked present" : `Checked in ${formatIn(mine.checked_in_at, zone, { hour: "numeric", minute: "2-digit" })}`}
          </p>
        ) : checkInWindowOpen(event) && (
          <Button variant="outline" className="h-12 w-full" asChild><Link to="/scan"><QrCode className="mr-2 h-5 w-5" />Scan to check in</Link></Button>
        )}

        {!ended && !cancelled && (
          <section>
            <div className="mb-2 flex items-baseline justify-between"><h2 className="section-title">RSVP</h2><p className="text-sm text-muted-foreground">{going} going</p></div>
            <div className="grid grid-cols-3 gap-2">
              {RSVPS.map(([value, label]) => (
                <Button key={value} variant="outline" aria-pressed={myRsvp === value} disabled={rsvp.isPending} onClick={() => rsvp.mutate(value)}
                  className={cn("h-11", myRsvp === value && "border-crimson bg-crimson text-crimson-foreground hover:bg-crimson/90 hover:text-crimson-foreground")}>
                  {label}
                </Button>
              ))}
            </div>
          </section>
        )}

        <EventOrganizers event={event} canManage={canManage} />

        <EventGallery event={event} />

        <EventTasks eventId={event.id} canAdd={canManage && !cancelled} />

        {canManage && (
          <section className="space-y-4 border-t border-border pt-4">
            <h2 className="section-title">Run this event</h2>
            {!cancelled && (!ended || checkInWindowOpen(event)) && <CheckInCode event={event} zone={zone} />}
            <Tabs defaultValue="members">
              <TabsList className="grid h-11 grid-cols-2"><TabsTrigger value="members" className="h-9">Attendance</TabsTrigger><TabsTrigger value="guests" className="h-9">Guests</TabsTrigger></TabsList>
              <TabsContent value="members" className="mt-4"><Roster event={event} zone={zone} /></TabsContent>
              <TabsContent value="guests" className="mt-4"><Guests event={event} zone={zone} /></TabsContent>
            </Tabs>
            <div className="flex gap-2">
              <Button variant="outline" className="h-11 flex-1" onClick={() => setConfirm("cancel")}>{cancelled ? "Restore event" : "Cancel event"}</Button>
              <Button variant="outline" className="h-11 flex-1 text-destructive" onClick={() => setConfirm("delete")}>Delete</Button>
            </div>
          </section>
        )}
      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "delete" ? "Delete this event?" : cancelled ? "Restore this event?" : "Cancel this event?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete" ? "Its RSVPs, attendance and guest list are deleted too. This cannot be undone."
                : cancelled ? "Check-in works again and it counts toward attendance." : "It stays on the calendar as cancelled. Check-in stops and it no longer counts toward attendance."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction onClick={act}>{confirm === "delete" ? "Delete" : cancelled ? "Restore" : "Cancel event"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
