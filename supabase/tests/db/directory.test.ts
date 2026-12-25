import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("member directory", () => {
  let db: Db;
  let xi: string, admin: string, member: string, alum: string, outsider: string, loose: string;
  type Row = { key: string; user_id: string | null; alumni_id: string | null; full_name: string; email: string | null; phone: string | null; role: string; title: string | null; is_advisor: boolean; industry: string | null };
  const list = async (user: string) => {
    await db.asUser(user);
    return (await db.query<Row>("SELECT * FROM public.get_directory($1)", [xi])).rows;
  };

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin", fullName: "Admin Test" });
    member = await db.createUser({ fullName: "Member Test", phone: "555-0100" });
    alum = await db.createUser({ role: "alumni", fullName: "Alum Test", email: "alum@example.test" });
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await db.query<{ r: string }>("SELECT public.default_chapter_id() AS r")).rows[0].r;
    await db.query("UPDATE auth.users SET email_confirmed_at = now()");
    await db.query("INSERT INTO public.alumni (chapter_id, full_name, email, graduation_year, industry) VALUES ($1, 'Alum T.', 'ALUM@example.test', 2010, 'Law')", [xi]);
    loose = (await db.query<{ id: string }>("INSERT INTO public.alumni (chapter_id, full_name, email, phone, graduation_year) VALUES ($1, 'Loose Alum', 'loose@example.test', '555-0101', 1999) RETURNING id", [xi])).rows[0].id;
  }, 60_000);

  it("shows each person once, folding an alumni record into its account", async () => {
    const rows = await list(admin);
    expect(rows.map((r) => r.full_name)).toEqual(["Admin Test", "Alum Test", "Loose Alum", "Member Test"]);
    expect(rows[1]).toMatchObject({ user_id: alum, role: "alumni", industry: "Law" });
    expect(rows[1].alumni_id).toBeTruthy();
  });

  it("shows contact details to leaders and the person only", async () => {
    const find = (rows: Row[], name: string) => rows.find((r) => r.full_name === name)!;
    expect(find(await list(admin), "Loose Alum")).toMatchObject({ email: "loose@example.test", phone: "555-0101" });
    const seen = await list(member);
    expect(find(seen, "Loose Alum")).toMatchObject({ email: null, phone: null });
    expect(find(seen, "Admin Test").email).toBeNull();
    expect(find(seen, "Member Test").phone).toBe("555-0100");
    await expectDenied(db.query("SELECT email FROM public.alumni"), /permission denied/);
    await expectDenied(db.query("SELECT phone FROM public.alumni"), /permission denied/);
    expect((await db.query("SELECT full_name FROM public.alumni")).rows).toHaveLength(2);
  });

  it("shows nothing to outsiders and leaves out pending members", async () => {
    expect(await list(outsider)).toEqual([]);
    await db.asAnon();
    await expectDenied(db.query("SELECT * FROM public.get_directory($1)", [xi]), /permission denied/);
    await db.asSuperuser();
    await db.query("INSERT INTO public.chapter_memberships (chapter_id, user_id, status) VALUES ($1, $2, 'pending')", [xi, outsider]);
    expect(await list(admin)).toHaveLength(4);
    expect(await list(outsider)).toEqual([]);
  });

  it("lets only leaders set titles and advisors, and audits it", async () => {
    await db.asUser(member);
    await expectDenied(db.query("SELECT public.set_chapter_advisor($1, NULL, $2, true)", [xi, loose]), /Not authorized/);
    await expectDenied(db.query("SELECT public.set_member_title($1, $2, 'Polemarch')", [xi, member]), /Not authorized/);
    await db.asUser(admin);
    await db.query("SELECT public.set_chapter_advisor($1, NULL, $2, true)", [xi, loose]);
    await db.query("SELECT public.set_member_title($1, $2, 'Historian')", [xi, member]);
    const rows = await list(member);
    expect(rows.filter((r) => r.is_advisor).map((r) => r.full_name)).toEqual(["Loose Alum"]);
    expect(rows.find((r) => r.user_id === member)!.title).toBe("Historian");
    await db.asSuperuser();
    expect((await db.query("SELECT 1 FROM public.audit_log WHERE action_type IN ('advisor_changed', 'title_changed')")).rows).toHaveLength(2);
  });

  it("lets leaders put one of several advisors at the top, and nobody else", async () => {
    const top = async () => (await db.query<{ lead_advisor: string | null }>("SELECT lead_advisor FROM public.chapters WHERE id = $1", [xi])).rows[0].lead_advisor;
    await db.asUser(admin);
    await db.query("SELECT public.set_chapter_advisor($1, NULL, $2, true)", [xi, loose]);
    await db.query("SELECT public.set_chapter_advisor($1, $2, NULL, true)", [xi, alum]);
    await db.query("SELECT public.set_lead_advisor($1, $2)", [xi, loose]);
    expect(await top()).toBe(loose);
    await db.query("SELECT public.set_lead_advisor($1, $2)", [xi, alum]);
    await expectDenied(db.query("SELECT public.set_lead_advisor($1, $2)", [xi, member]), /Choose one of the chapter advisors/);
    await expectDenied(db.query("UPDATE public.chapters SET lead_advisor = $2 WHERE id = $1", [xi, loose]), /permission denied/);
    await db.asUser(member);
    expect(await top()).toBe(alum);
    await expectDenied(db.query("SELECT public.set_lead_advisor($1, $2)", [xi, loose]), /Not authorized/);
    await db.asUser(outsider);
    await expectDenied(db.query("SELECT public.set_lead_advisor($1, $2)", [xi, loose]), /Not authorized/);
    await db.asAnon();
    await expectDenied(db.query("SELECT public.set_lead_advisor($1, $2)", [xi, loose]), /permission denied/);
  });
});
