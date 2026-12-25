import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

const APPLE = "https://web.push.apple.com/abc";
describe("phone notifications", () => {
  let db: Db;
  let xi: string, admin: string, eboard: string, member: string, alum: string;
  const calls = async () => {
    await db.asSuperuser();
    return (await db.query<{ body: { ids: string[] }; headers: Record<string, string> }>("SELECT * FROM net.calls")).rows;
  };
  const told = async () => {
    await db.asSuperuser();
    return (await db.query<{ user_id: string; title: string; message: string; link: string }>("SELECT user_id, title, message, link FROM public.notifications ORDER BY created_at")).rows;
  };
  const event = (extra = "'all'", when = "now() + interval '2 days'") =>
    db.query<{ id: string }>(`INSERT INTO public.events (chapter_id, title, start_time, created_by, audience, location) VALUES ($1, 'Panel', ${when}, $2, ${extra}, 'Hall') RETURNING id`, [xi, admin]);

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
    member = await db.createUser();
    alum = await db.createUser({ role: "alumni" });
    await db.asSuperuser();
    xi = (await db.query<{ r: string }>("SELECT public.default_chapter_id() AS r")).rows[0].r;
    await db.exec(`CREATE SCHEMA net; CREATE TABLE net.calls (body jsonb, headers jsonb);
      CREATE FUNCTION net.http_post(url text, body jsonb, headers jsonb) RETURNS bigint LANGUAGE sql AS 'INSERT INTO net.calls VALUES (body, headers); SELECT 1::bigint';
      UPDATE public.push_config SET vapid_public = 'pub', vapid_private = 'priv'`);
  }, 60_000);
  beforeEach(async () => {
    await db.asSuperuser();
    await db.exec("DELETE FROM public.notifications; DELETE FROM net.calls");
  });

  it("ties a device to whoever is signed in on it", async () => {
    await db.asUser(eboard);
    await db.query("SELECT public.save_push_subscription($1, 'k', 'a')", [APPLE]);
    await db.asUser(member);
    await db.query("SELECT public.save_push_subscription($1, 'k', 'a')", [APPLE]);
    await db.asSuperuser();
    expect((await db.query("SELECT user_id FROM public.push_subscriptions")).rows).toEqual([{ user_id: member }]);
  });

  it("refuses addresses that are not a push service, and hides the keys", async () => {
    await db.asUser(member);
    for (const bad of ["http://web.push.apple.com/x", "https://169.254.169.254/latest", "https://push.apple.com.evil.test/x", "https://evil.test/?https://fcm.googleapis.com/"]) {
      await expectDenied(db.query("SELECT public.save_push_subscription($1, 'k', 'a')", [bad]), /push_endpoint/);
    }
    await expectDenied(db.query("INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, 'k', 'a')", [member, APPLE]), /permission denied/);
    await expectDenied(db.query("SELECT * FROM public.push_config"), /permission denied/);
    expect((await db.query<{ k: string }>("SELECT public.get_push_public_key() AS k")).rows[0].k).toBe("pub");
    await db.asAnon();
    await expectDenied(db.query("SELECT public.get_push_public_key()"), /permission denied/);
  });

  it("tells the audience about an event, and pushes only to people with a device", async () => {
    await db.asUser(admin);
    const id = (await event()).rows[0].id;
    const rows = await told();
    expect(new Set(rows.map((r) => r.user_id))).toEqual(new Set([eboard, member, alum]));
    expect(rows[0]).toMatchObject({ title: "New event: Panel", link: `/events/${id}` });
    expect(rows[0].message).toMatch(/^\w{3}, \w{3} \d+ at \d+:\d\d [AP]M, Hall$/);
    const pushed = await calls();
    expect(pushed).toHaveLength(1);
    expect(pushed[0].body.ids).toHaveLength(1);
    expect(pushed[0].headers["x-push-secret"]).toHaveLength(64);

    await db.query("DELETE FROM public.notifications");
    await db.asUser(admin);
    await db.query("UPDATE public.events SET description = 'x' WHERE id = $1", [id]);
    await db.query("UPDATE public.events SET status = 'cancelled' WHERE id = $1", [id]);
    expect([...new Set((await told()).map((r) => r.title))]).toEqual(["Cancelled: Panel"]);
  });

  it("keeps E-Board events to the E-Board and says nothing about past ones", async () => {
    await db.asUser(admin);
    await event("'e_board'");
    await event("'all'", "now() - interval '2 days'");
    expect((await told()).map((r) => r.user_id)).toEqual([eboard]);
  });

  it("tells someone once when a task becomes theirs", async () => {
    await db.asUser(admin);
    const id = (await db.query<{ id: string }>("INSERT INTO public.tasks (chapter_id, title, assigned_to, created_by) VALUES ($1, 'Book room', $2, $3) RETURNING id", [xi, member, admin])).rows[0].id;
    await db.query("UPDATE public.tasks SET title = 'Book hall' WHERE id = $1", [id]);
    await db.query("INSERT INTO public.tasks (chapter_id, title, assigned_to, created_by) VALUES ($1, 'Mine', $2, $2)", [xi, admin]);
    expect((await told()).map((r) => [r.user_id, r.message])).toEqual([[member, "Book room"]]);
  });

  it("still saves the notification when delivery breaks", async () => {
    await db.asSuperuser();
    await db.exec("ALTER TABLE net.calls RENAME TO broken");
    await db.asUser(admin);
    await event();
    await db.asSuperuser();
    await db.exec("ALTER TABLE net.broken RENAME TO calls");
    expect(await told()).toHaveLength(3);
  });
});
