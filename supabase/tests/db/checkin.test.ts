import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

type R = Record<string, unknown> & { status: string };

describe("events, check-in and attendance", () => {
  let db: Db;
  let xi: string, admin: string, eboard: string, member: string, late: string, alum: string, outsider: string;

  const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<{ r: T }>(sql, params)).rows[0]?.r;
  // Hours are relative to now; negative is past.
  const event = async (from: number, to: number, extra: Record<string, unknown> = {}) => {
    await db.asSuperuser();
    const cols = { title: "Test event", chapter_id: xi, created_by: admin, ...extra };
    const keys = Object.keys(cols);
    return (await one<string>(
      `INSERT INTO public.events (start_time, end_time, ${keys.join(",")}) VALUES (now() + $1 * interval '1 hour', now() + $2 * interval '1 hour', ${keys.map((_, i) => `$${i + 3}`).join(",")}) RETURNING id AS r`,
      [from, to, ...Object.values(cols)],
    ))!;
  };
  const code = async (id: string) => {
    await db.asUser(admin);
    return (await one<{ code: string | null; state: string }>("SELECT public.issue_checkin_code($1) AS r", [id]))!;
  };
  const open = async (c: string | null) => (await one<R>("SELECT public.open_checkin($1) AS r", [c]))!;
  const checkIn = async (ticket: unknown, lat: number | null = null, lng: number | null = null) =>
    (await one<R>("SELECT public.check_in($1, $2, $3) AS r", [ticket, lat, lng]))!;
  const scan = async (user: string, id: string) => {
    const c = (await code(id)).code;
    await db.asUser(user);
    const o = await open(c);
    return o.status === "ok" ? checkIn(o.ticket) : o;
  };
  const guest = async (id: string, name: string, email: string | null = null, org: string | null = null) => {
    const c = (await code(id)).code;
    await db.asAnon();
    const o = await open(c);
    return (await one<R>("SELECT public.guest_check_in($1, $2, $3, $4) AS r", [o.ticket, name, email, org]))!;
  };

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
    member = await db.createUser();
    late = await db.createUser();
    alum = await db.createUser({ role: "alumni" });
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await one<string>("SELECT public.default_chapter_id() AS r"))!;
    await db.query("UPDATE public.chapter_memberships SET joined_at = now() - interval '1 year' WHERE user_id <> $1", [late]);
    await db.query("UPDATE public.chapter_memberships SET joined_at = now() - interval '2 days' WHERE user_id = $1", [late]);
  }, 60_000);

  it("accepts a fresh code once and records server-side details", async () => {
    const id = await event(-1, 1);
    expect(await scan(member, id)).toMatchObject({ status: "checked_in", event_id: id });
    expect(await scan(member, id)).toMatchObject({ status: "already" });
    await db.asSuperuser();
    const { rows } = await db.query("SELECT status, method FROM public.attendance WHERE event_id = $1", [id]);
    expect(rows).toEqual([{ status: "present", method: "qr" }]);
  });

  it("rejects the event id, an old code, a reused ticket and someone else's ticket", async () => {
    const id = await event(-1, 1);
    await db.asUser(member);
    expect((await open(id)).status).toBe("expired");
    const old = (await code(id)).code;
    await db.asSuperuser();
    await db.query("UPDATE public.checkin_tokens SET expires_at = now() - interval '1 second' WHERE event_id = $1", [id]);
    await db.asUser(member);
    expect((await open(old)).status).toBe("expired");

    const fresh = (await code(id)).code;
    await db.asUser(member);
    const ticket = (await open(fresh)).ticket;
    await db.asUser(eboard);
    expect((await checkIn(ticket)).status).toBe("expired");
    await db.asUser(member);
    expect((await checkIn(ticket)).status).toBe("checked_in");
    expect((await checkIn(ticket)).status).toBe("expired");
  });

  it("stores no usable code in the database and hides the tables from clients", async () => {
    const id = await event(-1, 1);
    const { code: c } = await code(id);
    await db.asSuperuser();
    expect(await one<number>("SELECT count(*)::int AS r FROM public.checkin_tokens WHERE encode(token_hash, 'escape') = $1", [c])).toBe(0);
    for (const who of [() => db.asUser(admin), () => db.asAnon()]) {
      await who();
      await expectDenied(db.query("SELECT * FROM public.checkin_tokens"), /permission denied/);
    }
  });

  it("blocks direct writes and codes for people who do not run the event", async () => {
    const id = await event(-1, 1);
    for (const user of [member, admin]) {
      await db.asUser(user);
      await expectDenied(db.query("INSERT INTO public.attendance (user_id, event_id) VALUES ($1, $2)", [user, id]), /permission denied/);
    }
    await db.asUser(member);
    await expectDenied(db.query("SELECT public.issue_checkin_code($1)", [id]), /Not authorized/);
    await expectDenied(db.query("SELECT public.set_attendance($1, $2, 'present', 'I was there')", [id, member]), /Not authorized/);
    await expectDenied(db.query("SELECT public.new_checkin_token($1, 'code', interval '1 day')", [id]), /permission denied/);
    await db.asAnon();
    await expectDenied(db.query("SELECT public.issue_checkin_code($1)", [id]), /permission denied/);
    await expectDenied(db.query("SELECT public.check_in('x')"), /permission denied/);
  });

  it("follows the window, pause, cancellation and chapter boundary", async () => {
    expect((await code(await event(5, 6))).state).toBe("not_open");
    expect((await code(await event(-6, -5))).state).toBe("closed");
    expect((await code(await event(-1, 1, { checkin_paused: true }))).state).toBe("paused");
    expect(await code(await event(-1, 1, { status: "cancelled" }))).toMatchObject({ state: "cancelled", code: null });
    expect((await scan(outsider, await event(-1, 1))).status).toBe("not_member");
  });

  it("uses location only as an extra check", async () => {
    const id = await event(-1, 1, { checkin_lat: 38.9227, checkin_lng: -77.0194, checkin_radius_m: 200 });
    const c = (await code(id)).code;
    await db.asUser(member);
    const o = await open(c);
    expect(o.needs_location).toBe(true);
    expect((await checkIn(o.ticket)).status).toBe("location_required");
    expect((await checkIn(o.ticket, 33.2, -87.5)).status).toBe("too_far");
    expect((await checkIn(o.ticket, 38.9228, -77.0195)).status).toBe("checked_in");
  });

  it("slows down guessing", async () => {
    await db.asUser(outsider);
    for (let i = 0; i < 20; i++) await open(`guess-${i}`);
    expect((await open("guess-x")).status).toBe("rate_limited");
  });

  it("enforces each guest access level and separates guests from members", async () => {
    expect((await guest(await event(-1, 1), "Pat Guest")).status).toBe("members_only");
    const pub = await event(-1, 1, { guest_access: "public", guest_organization: "required" });
    expect((await guest(pub, "Pat Guest")).status).toBe("invalid_organization");
    expect((await guest(pub, "http://spam.test", null, "Org")).status).toBe("invalid_name");
    expect((await guest(pub, "Pat Guest", "bad", "Org")).status).toBe("invalid_email");
    expect((await guest(pub, "Pat Guest", "pat@example.test", "Org")).status).toBe("checked_in");
    expect((await guest(pub, "Pat G", "PAT@example.test", "Org")).status).toBe("already");

    const inv = await event(-1, 1, { guest_access: "invited" });
    expect((await guest(inv, "Sam", "sam@example.test")).status).toBe("not_invited");
    await db.asUser(admin);
    await db.query("SELECT public.add_event_guest($1, 'Sam Lee', 'sam@example.test')", [inv]);
    expect((await guest(inv, "Sam", "sam@example.test")).status).toBe("checked_in");

    await db.asUser(member);
    expect((await db.query("SELECT * FROM public.event_guests")).rows).toHaveLength(0);
    await db.asAnon();
    await expectDenied(db.query("SELECT * FROM public.event_guests"), /permission denied/);
    await db.asUser(admin);
    expect((await db.query("SELECT * FROM public.event_guests WHERE event_id = $1", [pub])).rows).toHaveLength(1);
  });

  it("shows a guest nothing beyond the one event", async () => {
    const c = (await code(await event(-1, 1, { guest_access: "public" }))).code;
    await db.asAnon();
    expect(Object.keys(await open(c)).sort()).toEqual(
      ["chapter", "guest_access", "guest_email", "guest_organization", "member", "needs_location", "retention_days", "status", "ticket", "title"]);
  });

  it("requires a reason for corrections and audits them", async () => {
    const id = await event(-3, -2);
    await db.asUser(admin);
    await expectDenied(db.query("SELECT public.set_attendance($1, $2, 'excused', ' ')", [id, member]), /reason/);
    await db.query("SELECT public.set_attendance($1, $2, 'excused', 'Class conflict')", [id, member]);
    const { rows } = await db.query<{ details: R }>("SELECT details FROM public.audit_log WHERE action_type = 'attendance_corrected'");
    expect(rows[0].details).toMatchObject({ from: "absent", to: "excused", reason: "Class conflict" });
    await expectDenied(db.query("SELECT public.set_attendance($1, $2, 'present', 'Testing')", [id, outsider]), /Not a member/);
  });

  it("calculates attendance only from events that count", async () => {
    await db.asSuperuser();
    await db.query("DELETE FROM public.events");
    const required = { attendance_required: true };
    const past = [];
    for (let day = 10; day < 14; day++) past.push(await event(-24 * day, -24 * day + 2, required));
    const recent = await event(-24, -22, required);
    await event(-48, -46);                                          // optional
    await event(24, 26, required);                                  // upcoming
    await event(-72, -70, { ...required, status: "cancelled" });
    await event(-96, -94, { ...required, audience: "e_board" });
    await db.asUser(admin);
    for (const id of past.slice(0, 3)) await db.query("SELECT public.set_attendance($1, $2, 'present', 'Sign-in sheet')", [id, member]);
    await db.query("SELECT public.set_attendance($1, $2, 'excused', 'Illness')", [past[3], member]);
    await db.query("SELECT public.set_attendance($1, $2, 'present', 'Sign-in sheet')", [recent, late]);

    const { rows } = await db.query<{ user_id: string; eligible: number; attended: number; excused: number; rate: string | null }>(
      "SELECT * FROM public.attendance_report($1)", [xi]);
    const of = (id: string) => rows.find((r) => r.user_id === id);
    expect(of(member)).toMatchObject({ eligible: 5, attended: 3, excused: 1, rate: "75.0" });
    expect(of(late)).toMatchObject({ eligible: 1, attended: 1, excused: 0, rate: "100.0" });
    expect(of(eboard)).toMatchObject({ eligible: 6, attended: 0, rate: "0.0" });
    expect(of(alum)).toBeUndefined();

    await db.asUser(member);
    const own = (await db.query<{ user_id: string }>("SELECT * FROM public.attendance_report($1)", [xi])).rows;
    expect(own.map((r) => r.user_id)).toEqual([member]);
    const none = (await db.query<{ rate: string | null }>("SELECT * FROM public.attendance_report($1, now() - interval '1 hour')", [xi])).rows;
    expect(none[0].rate).toBeNull();
    await db.asUser(outsider);
    expect((await db.query("SELECT * FROM public.attendance_report($1)", [xi])).rows).toHaveLength(0);
    await expectDenied(db.query("SELECT * FROM public.attendance_facts($1)", [xi]), /permission denied/);
  });

  it("keeps E-Board and committee events from alumni", async () => {
    const id = await event(-1, 1, { audience: "e_board" });
    await db.asUser(alum);
    expect((await db.query("SELECT id FROM public.events WHERE id = $1", [id])).rows).toHaveLength(0);
    expect((await scan(alum, id)).status).toBe("not_member");
  });

  it("applies permission overrides without letting anyone raise their own", async () => {
    const can = (user: string) => one<boolean>("SELECT public.member_has_permission($1, $2, 'manage_events') AS r", [user, xi]);
    await db.asUser(member);
    await expectDenied(db.query("SELECT public.set_member_permission($1, $2, 'manage_events', true)", [xi, member]), /Only chapter admins/);
    await expectDenied(db.query("INSERT INTO public.member_permissions VALUES ($1, $2, 'manage_events', true)", [xi, member]), /permission denied/);
    await db.asUser(eboard);
    await expectDenied(db.query("SELECT public.set_member_permission($1, $2, 'manage_events', true)", [xi, eboard]), /Only chapter admins/);
    await db.asUser(admin);
    await db.query("SELECT public.set_member_permission($1, $2, 'manage_events', true)", [xi, alum]);
    await db.query("SELECT public.set_member_permission($1, $2, 'manage_events', false)", [xi, eboard]);
    await db.asSuperuser();
    expect([await can(alum), await can(eboard), await can(member), await can(admin)]).toEqual([true, false, false, true]);
  });

  it("lets a chair run only their own committee", async () => {
    await db.asUser(admin);
    const mine = await one<string>("INSERT INTO public.committees (chapter_id, name) VALUES ($1, 'Service') RETURNING id AS r", [xi]);
    const other = await one<string>("INSERT INTO public.committees (chapter_id, name) VALUES ($1, 'Social') RETURNING id AS r", [xi]);
    await db.query("INSERT INTO public.committee_members VALUES ($1, $2, true)", [mine, member]);
    await db.asUser(member);
    await db.query("INSERT INTO public.committee_members VALUES ($1, $2, false)", [mine, late]);
    await expectDenied(db.query("INSERT INTO public.committee_members VALUES ($1, $2, true)", [mine, eboard]), /row-level security/);
    await expectDenied(db.query("INSERT INTO public.committee_members VALUES ($1, $2, false)", [other, late]), /row-level security/);
    await expectDenied(db.query("INSERT INTO public.committee_members VALUES ($1, $2, false)", [mine, outsider]), /row-level security/);
  });

  it("does not let an organizer reassign an event or point it at another chapter's file", async () => {
    const id = await event(1, 2);
    await db.asUser(admin);
    await expectDenied(db.query("UPDATE public.events SET created_by = $1 WHERE id = $2", [member, id]), /creator cannot change/);
    await expectDenied(db.query("UPDATE public.events SET flyer_path = 'other/x.png' WHERE id = $1", [id]), /uploaded to this chapter/);
  });

  it("keeps event images private to people who can see the event", async () => {
    const put = (name: string) => db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('chapter-media', $1)", [name]);
    const file = (owner: string, chapter = xi) => `${chapter}/${owner}/${crypto.randomUUID()}.webp`;
    await db.asUser(late);
    await expectDenied(put(file(late)), /row-level security/);
    await db.asUser(admin);
    await expectDenied(put(file(eboard)), /row-level security/);
    await expectDenied(put(file(admin, crypto.randomUUID())), /row-level security/);
    await expectDenied(put(`${xi}/${admin}/../x.webp`), /row-level security/);
    const path = file(admin);
    await put(path);
    const sees = async (user: string) => {
      await db.asUser(user);
      return (await db.query("SELECT 1 FROM storage.objects WHERE name = $1", [path])).rows.length === 1;
    };
    expect(await sees(member)).toBe(false);
    const id = await event(1, 2, { flyer_path: path, audience: "e_board" });
    expect(await sees(member)).toBe(true);
    expect(await sees(alum)).toBe(false);
    expect(await sees(outsider)).toBe(false);
    await db.asUser(member);
    await db.query("DELETE FROM storage.objects WHERE name = $1", [path]);
    expect(await sees(admin)).toBe(true);
    await db.asSuperuser();
    await db.query("DELETE FROM public.events WHERE id = $1", [id]);
  });

  it("deletes guest records once the chapter's retention period passes", async () => {
    const old = await event(-24 * 200, -24 * 200 + 1);
    const recent = await event(-24 * 10, -24 * 10 + 1);
    await db.asSuperuser();
    for (const id of [old, recent]) await db.query("INSERT INTO public.event_guests (event_id, chapter_id, name) VALUES ($1, $2, 'Test Guest')", [id, xi]);
    await db.query("SELECT public.purge_old_guests()");
    const { rows } = await db.query("SELECT event_id FROM public.event_guests WHERE event_id IN ($1, $2)", [old, recent]);
    expect(rows).toEqual([{ event_id: recent }]);
    await db.asUser(admin);
    await expectDenied(db.query("SELECT public.purge_old_guests()"), /permission denied/);
  });

  it("validates time zones", async () => {
    await db.asUser(admin);
    await db.query("UPDATE public.chapters SET timezone = 'America/Chicago' WHERE id = $1", [xi]);
    await expectDenied(db.query("UPDATE public.chapters SET timezone = 'Mars/Base' WHERE id = $1", [xi]), /time zone/);
  });

  it("keeps old messages and attachments but gives nobody access", async () => {
    await db.asSuperuser();
    await db.query("INSERT INTO public.direct_messages (sender_id, recipient_id, content) VALUES ($1, $2, 'old')", [member, admin]);
    await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('chat-attachments', $1)", [`c/${member}/old.pdf`]);
    for (const who of [() => db.asUser(admin), () => db.asUser(member), () => db.asAnon()]) {
      await who();
      for (const t of ["messages", "channels", "channel_members", "direct_messages"]) {
        await expectDenied(db.query(`SELECT * FROM public.${t}`), /permission denied/);
      }
      expect((await db.query("SELECT 1 FROM storage.objects WHERE bucket_id = 'chat-attachments'")).rows).toHaveLength(0);
    }
    await db.asSuperuser();
    expect((await db.query("SELECT 1 FROM public.direct_messages WHERE content = 'old'")).rows).toHaveLength(1);
  });
});
