import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

const DENIED = /permission denied|row-level security|Only the platform owner|Not authorized/;
type Result = { status: string; chapter_id: string; name: string };

describe("platform ownership", () => {
  let db: Db;
  let owner: string;
  let admin: string;
  let member: string;
  let xi: string;

  const create = async (name: string, type: string, university: string | null = null, confirm = false) =>
    (await db.query<{ r: Result }>("SELECT public.create_chapter($1, $2, $3, NULL, $4) AS r", [name, type, university, confirm])).rows[0].r;
  const count = async () => {
    await db.asSuperuser();
    return (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.chapters")).rows[0].n;
  };

  beforeAll(async () => {
    db = await createDb();
    owner = await db.createUser({ noChapter: true });
    admin = await db.createUser({ role: "admin" });
    member = await db.createUser();
    await db.asSuperuser();
    await db.query("INSERT INTO public.platform_owners (user_id) VALUES ($1)", [owner]);
    xi = (await db.query<{ id: string }>("SELECT public.default_chapter_id() AS id")).rows[0].id;
    await db.asUser(owner);
    await db.query("SELECT public.update_chapter_identity($1, 'Xi', 'undergraduate', 'Howard University', 'Washington, DC')", [xi]);
  }, 60_000);

  it("lets the owner create a chapter with its own join code", async () => {
    await db.asUser(owner);
    const made = await create("Beta", "undergraduate", "Example State University");
    expect(made.status).toBe("created");
    const { rows } = await db.query<{ name: string; join_code: string }>("SELECT name, join_code FROM public.list_platform_chapters()");
    expect(rows.find((r) => r.name === "Beta")?.join_code).toMatch(/^[A-Z2-9]{10}$/);
  });

  it.each(["Xi", "XI", " xi  chapter ", "Ξ", "ξ", "The Xi Chapter of Kappa Alpha Psi Fraternity, Inc.", "X.i.", "Kappa Alpha Psi"])(
    "never creates a second record for %j",
    async (name) => {
      const before = await count();
      await db.asUser(owner);
      if (name === "Kappa Alpha Psi") {
        await expectDenied(create(name, "undergraduate", "Another University", true), /own name|already exists/);
      } else {
        expect(await create(name, "undergraduate", "Another University", true)).toMatchObject({ status: "exists", chapter_id: xi });
      }
      expect(await count()).toBe(before);
    },
  );

  it("matches on university, former names and aliases", async () => {
    await db.asUser(owner);
    expect(await create("Zzz", "undergraduate", "howard univ.", true)).toMatchObject({ status: "exists", chapter_id: xi });
    expect(await create("Zzz", "undergraduate", "Howard")).toMatchObject({ status: "similar", chapter_id: xi });
    await db.query("SELECT public.add_chapter_alias($1, 'HU Nupes')", [xi]);
    expect(await create("hu-nupes", "alumni")).toMatchObject({ status: "exists", chapter_id: xi });

    const dc = await create("Washington (DC) Alumni", "alumni");
    expect(dc.status).toBe("created");
    expect(await create("Washington D.C. Alum Chapter", "alumni")).toMatchObject({ status: "exists", chapter_id: dc.chapter_id });
    expect(await create("Washingtn DC Alumni", "alumni")).toMatchObject({ status: "similar", chapter_id: dc.chapter_id });
    await db.query("SELECT public.update_chapter_identity($1, 'Capital City Alumni', 'alumni')", [dc.chapter_id]);
    expect(await create("Washington DC Alumni", "alumni")).toMatchObject({ status: "exists", chapter_id: dc.chapter_id });
    await expectDenied(db.query("SELECT public.add_chapter_alias($1, 'Xi')", [dc.chapter_id]), /already exists/);
    await expectDenied(db.query("SELECT public.update_chapter_identity($1, 'Xi', 'alumni')", [dc.chapter_id]), /already exists/);
  });

  it("enforces uniqueness even for direct database writes", async () => {
    await db.asSuperuser();
    await expectDenied(db.query("INSERT INTO public.chapters (name) VALUES ('ΞΙ'), ('XI')"), /already exists/);
    await db.asService();
    await expectDenied(db.query("INSERT INTO public.chapters (name) VALUES ('Xi Chapter')"), /already exists/);
  });

  it("refuses creation by admins, members and anonymous callers on every route", async () => {
    const before = await count();
    for (const as of [() => db.asUser(admin), () => db.asUser(member), () => db.asAnon()]) {
      await as();
      await expectDenied(create("Gamma", "undergraduate", "Gamma University"), DENIED);
      await expectDenied(db.query("INSERT INTO public.chapters (name) VALUES ('Gamma')"), DENIED);
      await expectDenied(db.query("SELECT public.set_chapter_status($1, 'suspended')", [xi]), DENIED);
      await expectDenied(db.query("SELECT * FROM public.list_platform_chapters()"), DENIED);
      await expectDenied(db.query("SELECT public.assign_chapter_admin($1, 'x@example.test')", [xi]), DENIED);
    }
    await db.asUser(admin);
    await expectDenied(db.query("UPDATE public.chapters SET name = 'Gamma' WHERE id = $1", [xi]), DENIED);
    expect(await count()).toBe(before);
  });

  it("never lets anyone take the owner role", async () => {
    for (const as of [() => db.asUser(admin), () => db.asUser(member), () => db.asUser(owner), () => db.asAnon(), () => db.asService()]) {
      await as();
      await expectDenied(db.query("INSERT INTO public.platform_owners (user_id) VALUES ($1)", [admin]), DENIED);
      await expectDenied(db.query("UPDATE public.platform_owners SET user_id = $1", [admin]), DENIED);
    }
    await db.asSuperuser();
    await expectDenied(db.query("INSERT INTO public.platform_owners (user_id) VALUES ($1)", [admin]), /platform_owners_only_one/);
  });

  it("cuts off access while a chapter is inactive and keeps its data", async () => {
    await db.asSuperuser();
    await db.query("INSERT INTO public.events (title, start_time, chapter_id) VALUES ('kept', now(), $1)", [xi]);
    const seen = async () => {
      await db.asUser(member);
      return (await db.query("SELECT 1 FROM public.events WHERE title = 'kept'")).rows.length;
    };
    expect(await seen()).toBe(1);
    await db.asUser(owner);
    await db.query("SELECT public.set_chapter_status($1, 'suspended')", [xi]);
    expect(await seen()).toBe(0);
    await db.asUser(owner);
    await db.query("SELECT public.set_chapter_status($1, 'active')", [xi]);
    expect(await seen()).toBe(1);
  });

  it("records owner actions in the audit log", async () => {
    await db.asUser(owner);
    const { rows } = await db.query<{ a: string }>("SELECT DISTINCT action_type AS a FROM public.audit_log WHERE user_id = $1 AND source = 'system'", [owner]);
    expect(rows.map((r) => r.a)).toEqual(expect.arrayContaining(
      ["chapter_created", "chapter_updated", "chapter_deactivated", "chapter_activated", "chapter_alias_added"]));
  });

  it("joining never creates a chapter, and guessing is rate limited", async () => {
    const before = await count();
    const guesser = await db.createUser({ noChapter: true });
    await db.asUser(guesser);
    const join = async (code: string) =>
      (await db.query<{ r: Result }>("SELECT public.join_chapter_with_code($1) AS r", [code])).rows[0].r.status;
    for (let i = 0; i < 10; i++) expect(await join(`BADCODE${i}`)).toBe("invalid");
    expect(await join("BADCODEX")).toBe("rate_limited");
    expect(await count()).toBe(before);
  });
});

describe("chapter isolation", () => {
  let db: Db;
  let a: string;
  let b: string;
  let adminA: string;
  let adminB: string;
  let memberB: string;
  let eventA: string;

  beforeAll(async () => {
    db = await createDb();
    adminA = await db.createUser({ role: "admin" });
    adminB = await db.createUser({ noChapter: true });
    memberB = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    a = (await db.query<{ id: string }>("SELECT public.default_chapter_id() AS id")).rows[0].id;
    b = (await db.query<{ id: string }>("INSERT INTO public.chapters (name) VALUES ('Beta') RETURNING id")).rows[0].id;
    await db.query("INSERT INTO public.chapter_memberships (chapter_id, user_id, role) VALUES ($1, $2, 'admin'), ($1, $3, 'member')", [b, adminB, memberB]);
    for (const ch of [a, b]) {
      await db.query("INSERT INTO public.tasks (title, chapter_id) VALUES ('t', $1)", [ch]);
      await db.query("INSERT INTO public.alumni (full_name, graduation_year, chapter_id) VALUES ('x', 2000, $1)", [ch]);
      await db.query("INSERT INTO public.documents (name, visibility, chapter_id) VALUES ('d', 'public', $1)", [ch]);
      await db.query("INSERT INTO public.document_folders (name, chapter_id) VALUES ('f', $1)", [ch]);
      await db.query("INSERT INTO public.violations (user_id, violation_type, chapter_id) VALUES ($1, 'v', $2)", [adminA, ch]);
    }
    eventA = (await db.query<{ id: string }>("INSERT INTO public.events (title, start_time, chapter_id) VALUES ('e', now(), $1) RETURNING id", [a])).rows[0].id;
    await db.query("INSERT INTO public.events (title, start_time, chapter_id) VALUES ('e', now(), $1)", [b]);
    await db.query("INSERT INTO public.attendance (user_id, event_id) VALUES ($1, $2)", [adminA, eventA]);
    await db.query("INSERT INTO public.rsvps (user_id, event_id) VALUES ($1, $2)", [adminA, eventA]);
  }, 60_000);

  it.each(["events", "tasks", "alumni", "documents", "document_folders", "violations"])("%s: another chapter's admin sees and changes only their own", async (table) => {
    await db.asUser(adminB);
    const { rows } = await db.query<{ chapter_id: string }>(`SELECT chapter_id FROM public.${table}`);
    expect(rows.map((r) => r.chapter_id)).toEqual([b]);
    const touched = await db.query(`UPDATE public.${table} SET chapter_id = chapter_id WHERE chapter_id = $1 RETURNING 1`, [a]);
    expect(touched.rows).toHaveLength(0);
    const removed = await db.query(`DELETE FROM public.${table} WHERE chapter_id = $1 RETURNING 1`, [a]);
    expect(removed.rows).toHaveLength(0);
    await expectDenied(db.query(`UPDATE public.${table} SET chapter_id = $1 WHERE chapter_id = $2`, [a, b]), /cannot move/);
  });

  it("hides people, attendance, RSVPs, roles and the audit log", async () => {
    for (const user of [adminB, memberB]) {
      await db.asUser(user);
      for (const q of [
        "SELECT 1 FROM public.attendance",
        "SELECT 1 FROM public.rsvps",
        `SELECT 1 FROM public.profiles WHERE user_id = '${adminA}'`,
        `SELECT 1 FROM public.user_roles WHERE user_id = '${adminA}'`,
        `SELECT 1 FROM public.chapter_memberships WHERE chapter_id = '${a}'`,
        `SELECT 1 FROM public.audit_log WHERE chapter_id IS DISTINCT FROM '${b}'`,
        `SELECT 1 FROM public.get_member_directory('${a}')`,
        "SELECT 1 FROM public.get_member_directory()",
        `SELECT 1 FROM public.chapters WHERE id = '${a}'`,
      ]) {
        expect((await db.query(q)).rows, q).toHaveLength(0);
      }
      await expectDenied(db.query("INSERT INTO public.attendance (user_id, event_id) VALUES ($1, $2)", [user, eventA]), /row-level security/);
      await expectDenied(db.query("INSERT INTO public.rsvps (user_id, event_id) VALUES ($1, $2)", [user, eventA]), /row-level security/);
      await expectDenied(db.query("INSERT INTO public.tasks (title, created_by, chapter_id) VALUES ('x', $1, $2)", [user, a]), /row-level security/);
    }
    await db.asUser(adminB);
    expect((await db.query("SELECT 1 FROM public.get_member_directory($1)", [b])).rows).toHaveLength(2);
    await expectDenied(db.query("SELECT public.set_chapter_member_role($1, $2, 'member')", [a, adminA]), /Not authorized/);
    await expectDenied(db.query("SELECT public.create_notification($1, 't', 'm')", [adminA]), /Insufficient/);
    await expectDenied(db.query("SELECT public.create_announcement('t', 'm', NULL, NULL, $1)", [a]), /Only E-Board/);
  });

  it("sends announcements only to that chapter", async () => {
    await db.asUser(adminB);
    await db.query("SELECT public.create_announcement('hello', 'm', NULL, NULL, $1)", [b]);
    await db.asSuperuser();
    const { rows } = await db.query<{ user_id: string }>("SELECT user_id FROM public.notifications WHERE title = 'hello'");
    expect(rows.map((r) => r.user_id).sort()).toEqual([adminB, memberB].sort());
  });

  it("does not let a document row claim someone else's file", async () => {
    const memberA = await db.createUser();
    await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('documents', $1)", [`${adminA}/secret.pdf`]);
    await db.asUser(adminB);
    expect((await db.query("SELECT 1 FROM storage.objects")).rows).toHaveLength(0);
    await db.asUser(memberA);
    await expectDenied(
      db.query("INSERT INTO public.documents (name, file_url, created_by) VALUES ('mine', $1, $2)", [`${adminA}/secret.pdf`, memberA]),
      /file you uploaded/,
    );
  });

  it("keeps at least one admin and gives new accounts no chapter access", async () => {
    await db.asUser(adminB);
    await expectDenied(db.query("SELECT public.set_chapter_member_role($1, $2, 'member')", [b, adminB]), /at least one admin/);
    const fresh = await db.createUser({ noChapter: true });
    await db.asUser(fresh);
    for (const t of ["events", "tasks", "documents", "alumni", "chapters", "chapter_memberships"]) {
      expect((await db.query(`SELECT 1 FROM public.${t}`)).rows, t).toHaveLength(0);
    }
  });
});
