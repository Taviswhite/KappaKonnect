import { beforeEach, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("SEC-5 account deletion retention", () => {
  let db: Db;
  let leaver: string;
  let friend: string;
  let admin: string;

  beforeEach(async () => {
    db = await createDb();
    leaver = await db.createUser();
    friend = await db.createUser();
    admin = await db.createUser({ role: "admin" });

    await db.asUser(leaver);
    await db.query("INSERT INTO public.audit_log (user_id, action_type) VALUES ($1, 'did_something')", [leaver]);
    await db.query("INSERT INTO public.tasks (title, created_by) VALUES ('mine', $1)", [leaver]);
    await db.asUser(admin);
    await db.query("INSERT INTO public.tasks (title, created_by, assigned_to) VALUES ('assigned', $1, $2)", [admin, leaver]);
    await db.query("INSERT INTO public.events (title, start_time, created_by) VALUES ('e', now(), $1)", [admin]);
    await db.asSuperuser();
    await db.query("UPDATE public.events SET created_by = $1", [leaver]);
    // Messaging is retired, so these stand in for retained history.
    await db.query("INSERT INTO public.direct_messages (sender_id, recipient_id, content, created_at) VALUES ($1, $2, 'hi', now() - interval '1 minute')", [leaver, friend]);
    await db.query("INSERT INTO public.direct_messages (sender_id, recipient_id, content) VALUES ($1, $2, 'hello back')", [friend, leaver]);
  });

  it("deletes the auth user in one statement without touching other people's rows", async () => {
    await db.asSuperuser();
    await db.query("DELETE FROM auth.users WHERE id = $1", [leaver]);

    const dms = await db.query<{ sender_id: string | null; recipient_id: string | null }>(
      "SELECT sender_id, recipient_id FROM public.direct_messages ORDER BY created_at",
    );
    expect(dms.rows).toHaveLength(2);
    expect(dms.rows.map((r) => [r.sender_id, r.recipient_id])).toEqual([
      [null, friend],
      [friend, null],
    ]);

    await db.asUser(admin);
    const audit = await db.query<{ action_type: string; user_id: string | null }>(
      "SELECT action_type, user_id FROM public.audit_log WHERE action_type = 'did_something'",
    );
    expect(audit.rows).toEqual([{ action_type: "did_something", user_id: null }]);

    await db.asSuperuser();
    const tasks = await db.query<{ title: string; created_by: string | null; assigned_to: string | null }>(
      "SELECT title, created_by, assigned_to FROM public.tasks ORDER BY title",
    );
    expect(tasks.rows).toEqual([
      { title: "assigned", created_by: admin, assigned_to: null },
      { title: "mine", created_by: null, assigned_to: null },
    ]);
    const events = await db.query<{ created_by: string | null }>("SELECT created_by FROM public.events");
    expect(events.rows[0].created_by).toBeNull();
  });

  it("records the removal of the departing user's role as a system audit entry", async () => {
    await db.asSuperuser();
    await db.query("DELETE FROM auth.users WHERE id = $1", [leaver]);
    const { rows } = await db.query<{ source: string; target_id: string }>(
      "SELECT source, target_id FROM public.audit_log WHERE action_type = 'role_revoked'",
    );
    expect(rows).toEqual([{ source: "system", target_id: leaver }]);
  });

  it("is idempotent: deleting an already-deleted user affects nothing", async () => {
    await db.asSuperuser();
    await db.query("DELETE FROM auth.users WHERE id = $1", [leaver]);
    const second = await db.query("DELETE FROM auth.users WHERE id = $1 RETURNING 1", [leaver]);
    expect(second.rows).toHaveLength(0);
  });
});

describe("FUNC-5 audit log integrity", () => {
  let db: Db;
  let member: string;
  let admin: string;
  let eboard: string;

  beforeEach(async () => {
    db = await createDb();
    member = await db.createUser();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
  });

  it("pins actor, timestamp and source on client inserts", async () => {
    await db.asUser(eboard);
    await db.query(
      "INSERT INTO public.audit_log (user_id, action_type, created_at, source) VALUES ($1, 'update_committee', '2001-01-01', 'system')",
      [eboard],
    );
    await db.asSuperuser();
    const { rows } = await db.query<{ user_id: string; source: string; year: number }>(
      "SELECT user_id, source, extract(year FROM created_at)::int AS year FROM public.audit_log WHERE action_type = 'update_committee'",
    );
    expect(rows).toEqual([{ user_id: eboard, source: "client", year: new Date().getUTCFullYear() }]);
  });

  it("re-attributes a client insert that names someone else to the real caller", async () => {
    await db.asUser(member);
    await db.query("INSERT INTO public.audit_log (user_id, action_type) VALUES ($1, 'forged')", [admin]);
    await db.asSuperuser();
    const { rows } = await db.query<{ user_id: string }>("SELECT user_id FROM public.audit_log WHERE action_type = 'forged'");
    expect(rows).toEqual([{ user_id: member }]);
  });

  it("does not let anyone edit or delete audit rows through the API", async () => {
    await db.asUser(eboard);
    await db.query("INSERT INTO public.audit_log (user_id, action_type) VALUES ($1, 'x')", [eboard]);
    await db.asUser(admin);
    await expectDenied(db.query("UPDATE public.audit_log SET action_type = 'y'"), /permission denied/);
    await expectDenied(db.query("DELETE FROM public.audit_log"), /permission denied/);
  });

  it("records role changes made by an admin as trusted system entries", async () => {
    await db.asUser(admin);
    await db.query("UPDATE public.user_roles SET role = 'e_board' WHERE user_id = $1", [member]);
    await db.asSuperuser();
    const { rows } = await db.query<{ user_id: string; source: string; details: { role: string; previous_role: string } }>(
      "SELECT user_id, source, details FROM public.audit_log WHERE action_type = 'role_changed' AND target_id = $1",
      [member],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBe(admin);
    expect(rows[0].source).toBe("system");
    expect(rows[0].details).toEqual({ role: "e_board", previous_role: "member" });
  });

  it("still blocks non-admins from changing roles", async () => {
    await db.asUser(eboard);
    const { rows } = await db.query("UPDATE public.user_roles SET role = 'admin' WHERE user_id = $1 RETURNING 1", [eboard]);
    expect(rows).toHaveLength(0);
  });

  it("hides the audit log from ordinary members", async () => {
    await db.asUser(member);
    expect((await db.query("SELECT 1 FROM public.audit_log")).rows).toHaveLength(0);
  });
});

describe("tasks, events and violations authorization", () => {
  let db: Db;
  let member: string;
  let other: string;
  let chair: string;
  let eboard: string;

  beforeEach(async () => {
    db = await createDb();
    member = await db.createUser();
    other = await db.createUser();
    chair = await db.createUser({ role: "committee_chairman" });
    eboard = await db.createUser({ role: "e_board" });
  });

  it("lets a creator delete their own task and blocks others (previously a silent no-op)", async () => {
    await db.asUser(member);
    await db.query("INSERT INTO public.tasks (title, created_by) VALUES ('t', $1)", [member]);
    await db.asUser(other);
    expect((await db.query("DELETE FROM public.tasks RETURNING 1")).rows).toHaveLength(0);
    await db.asUser(member);
    expect((await db.query("DELETE FROM public.tasks RETURNING 1")).rows).toHaveLength(1);
  });

  it("blocks creating a task or event attributed to someone else", async () => {
    await db.asUser(member);
    await expectDenied(db.query("INSERT INTO public.tasks (title, created_by) VALUES ('t', $1)", [other]), /row-level security/);
    await db.asUser(chair);
    await expectDenied(
      db.query("INSERT INTO public.events (title, start_time, created_by) VALUES ('e', now(), $1)", [eboard]),
      /row-level security/,
    );
    await db.query("INSERT INTO public.events (title, start_time, created_by) VALUES ('e', now(), $1)", [chair]);
  });

  it("only lets officers and committee chairs create events", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query("INSERT INTO public.events (title, start_time, created_by) VALUES ('e', now(), $1)", [member]),
      /row-level security/,
    );
  });

  it("rejects an event that ends before it starts", async () => {
    await db.asUser(eboard);
    await expectDenied(
      db.query(
        "INSERT INTO public.events (title, start_time, end_time, created_by) VALUES ('e', now(), now() - interval '1 hour', $1)",
        [eboard],
      ),
      /events_end_after_start/,
    );
  });

  it("still enforces task assignment rules", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query("INSERT INTO public.tasks (title, created_by, assigned_to) VALUES ('t', $1, $2)", [member, other]),
      /cannot assign tasks/,
    );
    await db.asUser(chair);
    await db.query("INSERT INTO public.tasks (title, created_by, assigned_to) VALUES ('t', $1, $2)", [chair, other]);
  });

  it("restricts violations to admin and e_board", async () => {
    await db.asUser(eboard);
    await db.query("INSERT INTO public.violations (user_id, violation_type, created_by) VALUES ($1, 'Low attendance', $2)", [
      member,
      eboard,
    ]);
    await db.asUser(member);
    expect((await db.query("SELECT 1 FROM public.violations")).rows).toHaveLength(0);
    await expectDenied(
      db.query("INSERT INTO public.violations (user_id, violation_type) VALUES ($1, 'x')", [other]),
      /row-level security/,
    );
  });
});
