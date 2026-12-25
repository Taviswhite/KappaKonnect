import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { currentPosition } from "@/lib/checkin";

interface Opened {
  ticket: string;
  title: string;
  chapter: string;
  guest_access: "members" | "invited" | "public";
  guest_email: "off" | "optional" | "required";
  guest_organization: "off" | "optional" | "required";
  needs_location: boolean;
  retention_days: number;
}
interface Result { status: string; title?: string; event_id?: string }

// Everything that ends the visit. Statuses not listed can be corrected in place.
const FINAL: Record<string, [string, string?]> = {
  expired: ["This code has expired", "Scan the code on the organizer's screen again."],
  rate_limited: ["Too many attempts", "Wait a few minutes, then scan again."],
  not_open: ["Check-in is not open yet"],
  closed: ["Check-in has closed"],
  paused: ["Check-in is paused"],
  cancelled: ["This event is cancelled"],
  members_only: ["This event is for chapter members"],
};
const FIXABLE: Record<string, string> = {
  invalid_name: "Enter your full name",
  invalid_email: "Enter a valid email address",
  invalid_organization: "Enter your organization",
  not_invited: "That email is not on the guest list. Ask the organizer to add you.",
  location_required: "Allow location access, then try again",
  too_far: "You need to be at the event to check in",
  failed: "Could not check in. Check your connection and try again.",
};

const CheckIn = () => {
  const { code = "" } = useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [asGuest, setAsGuest] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", organization: "" });
  const started = useRef(false);
  const storageKey = `kc_checkin_${code}`;

  const finish = useCallback((r: Result) => {
    sessionStorage.removeItem(storageKey);
    setResult(r);
  }, [storageKey]);

  const send = useCallback(async (o: Opened, guest: typeof form | null) => {
    setBusy(true);
    setProblem(null);
    try {
      const place = o.needs_location ? await currentPosition().catch(() => null) : {};
      if (!place) return setProblem("location_required");
      const { data, error } = guest
        ? await supabase.rpc("guest_check_in", { _ticket: o.ticket, _name: guest.name, _email: guest.email || undefined, _organization: guest.organization || undefined, ...place })
        : await supabase.rpc("check_in", { _ticket: o.ticket, ...place });
      if (error) return setProblem("failed");
      const r = data as unknown as Result;
      if (r.status === "not_member") {
        if (o.guest_access === "members") finish({ status: "members_only" });
        else setAsGuest(true);
      } else if (r.status in FIXABLE) setProblem(r.status);
      else finish(r);
    } finally {
      setBusy(false);
    }
  }, [finish]);

  const open = useCallback(async () => {
    setBusy(true);
    setProblem(null);
    // Kept only for this tab, so signing in part-way does not need a new scan.
    const saved = sessionStorage.getItem(storageKey);
    let o: Opened;
    if (saved) o = JSON.parse(saved) as Opened;
    else {
      const { data, error } = await supabase.rpc("open_checkin", { _code: code });
      if (error) { setBusy(false); return setProblem("failed"); }
      const r = data as unknown as Opened & Result;
      if (r.status !== "ok") { setBusy(false); return finish(r); }
      o = r;
      sessionStorage.setItem(storageKey, JSON.stringify(o));
    }
    setOpened(o);
    if (user && !o.needs_location) await send(o, null);
    else setBusy(false);
  }, [code, finish, send, storageKey, user]);

  useEffect(() => {
    if (loading || started.current) return;
    started.current = true;
    void open();
  }, [loading, open]);

  const signIn = () => navigate("/auth", { state: { from: location } });
  const done = result?.status === "checked_in" || result?.status === "already";
  const message = result && (FINAL[result.status] ?? FINAL.expired);
  const wantEmail = opened && opened.guest_email !== "off";
  const wantOrg = opened && opened.guest_organization !== "off";

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-sm space-y-6">
        {done ? (
          <div role="status" className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-16 w-16 text-gold" aria-hidden="true" />
            <h1 className="text-2xl font-bold">{result!.status === "already" ? "Already checked in" : "Checked in"}</h1>
            <p>{result!.title ?? opened?.title}</p>
            {user && !asGuest && <Button className="h-11 w-full" variant="outline" asChild><Link to={result!.event_id ? `/events/${result!.event_id}` : "/events"}>Done</Link></Button>}
          </div>
        ) : message ? (
          <div role="alert" className="space-y-4 text-center">
            <h1 className="text-xl font-bold">{message[0]}</h1>
            {message[1] && <p className="text-muted-foreground">{message[1]}</p>}
            {user && <Button className="h-11 w-full" variant="outline" asChild><Link to="/scan">Scan again</Link></Button>}
          </div>
        ) : !opened || (busy && !asGuest) ? (
          problem ? (
            <div role="alert" className="space-y-4 text-center"><p className="font-medium">{FIXABLE[problem]}</p><Button className="h-11 w-full" onClick={open}>Try again</Button></div>
          ) : (
            <p role="status" className="text-center font-medium">Checking in…</p>
          )
        ) : (
          <>
            <header className="space-y-1 border-b-2 border-crimson pb-4">
              <p className="text-sm font-semibold text-gold">{opened.chapter.replace(/( chapter)?$/i, " Chapter")}</p>
              <h1 className="text-2xl font-bold">{opened.title}</h1>
              {opened.needs_location && <p className="text-sm text-muted-foreground">This event checks your location once to confirm you are there. It is not saved.</p>}
            </header>
            {problem && <p role="alert" className="font-medium text-destructive">{FIXABLE[problem]}</p>}
            {user && !asGuest ? (
              <Button className="h-12 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90" disabled={busy} onClick={() => send(opened, null)}>Check in</Button>
            ) : (
              <>
                {!user && <Button className="h-12 w-full bg-crimson text-crimson-foreground hover:bg-crimson/90" onClick={signIn}>Member sign in</Button>}
                {opened.guest_access !== "members" && (
                  <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void send(opened, form); }}>
                    <h2 className="text-base font-semibold">Guest check-in</h2>
                    <div className="space-y-1.5"><Label htmlFor="g-name">Full name</Label>
                      <Input id="g-name" className="h-11" autoComplete="name" required minLength={2} maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                    {wantEmail && <div className="space-y-1.5"><Label htmlFor="g-email">Email{opened.guest_email === "optional" && " (optional)"}</Label>
                      <Input id="g-email" type="email" className="h-11" autoComplete="email" required={opened.guest_email === "required"} maxLength={254} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>}
                    {wantOrg && <div className="space-y-1.5"><Label htmlFor="g-org">Organization{opened.guest_organization === "optional" && " (optional)"}</Label>
                      <Input id="g-org" className="h-11" autoComplete="organization" required={opened.guest_organization === "required"} maxLength={160} value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} /></div>}
                    <Button type="submit" variant="outline" className="h-12 w-full" disabled={busy}>{busy ? "Checking in…" : "Check in as guest"}</Button>
                    <p className="text-sm text-muted-foreground">Only this event's organizers can see these details. They are deleted {opened.retention_days} days after the event.</p>
                  </form>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
};

export default CheckIn;
