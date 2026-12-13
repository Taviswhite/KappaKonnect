import { beforeEach, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("SEC-7 private document storage", () => {
  let db: Db;
  let alice: string;
  let bob: string;
  let chair: string;
  let eboard: string;

  const addDoc = async (creator: string, name: string, visibility: string, sharedRoles: string[] = []) => {
    await db.asSuperuser();
    const path = `${creator}/${Date.now()}_${name}`;
    await db.query("INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('documents', $1, $2)", [path, creator]);
    await db.query(
      "INSERT INTO public.documents (name, file_url, created_by, visibility, shared_with_roles) VALUES ($1, $2, $3, $4, $5)",
      [name, path, creator, visibility, sharedRoles],
    );
    return path;
  };

  const canRead = async (user: string, path: string) => {
    await db.asUser(user);
    const { rows } = await db.query("SELECT 1 FROM storage.objects WHERE bucket_id = 'documents' AND name = $1", [path]);
    return rows.length === 1;
  };

  beforeEach(async () => {
    db = await createDb();
    alice = await db.createUser();
    bob = await db.createUser();
    chair = await db.createUser({ role: "committee_chairman" });
    eboard = await db.createUser({ role: "e_board" });
  });

  it("keeps the bucket private", async () => {
    await db.asSuperuser();
    const { rows } = await db.query<{ public: boolean }>("SELECT public FROM storage.buckets WHERE id = 'documents'");
    expect(rows[0].public).toBe(false);
  });

  it("does not expose a private file just because some other document is public (live bug)", async () => {
    const privatePath = await addDoc(alice, "medical.pdf", "private");
    await addDoc(eboard, "bylaws.pdf", "public");
    expect(await canRead(bob, privatePath)).toBe(false);
  });

  it("does not let a member list other members' files", async () => {
    await addDoc(alice, "a.pdf", "private");
    await addDoc(alice, "b.pdf", "private");
    await addDoc(eboard, "bylaws.pdf", "public");
    await db.asUser(bob);
    const { rows } = await db.query<{ name: string }>("SELECT name FROM storage.objects WHERE bucket_id = 'documents'");
    expect(rows.every((r) => r.name.startsWith(eboard))).toBe(true);
  });

  it("follows document visibility for public, own, shared-by-role and admin access", async () => {
    const pub = await addDoc(eboard, "bylaws.pdf", "public");
    const own = await addDoc(alice, "mine.pdf", "private");
    const shared = await addDoc(alice, "chairs.pdf", "shared", ["committee_chairman"]);
    expect(await canRead(bob, pub)).toBe(true);
    expect(await canRead(alice, own)).toBe(true);
    expect(await canRead(bob, own)).toBe(false);
    expect(await canRead(chair, shared)).toBe(true);
    expect(await canRead(bob, shared)).toBe(false);
    expect(await canRead(eboard, own)).toBe(true);
  });

  it("denies anonymous reads", async () => {
    const pub = await addDoc(eboard, "bylaws.pdf", "public");
    await db.asAnon();
    const { rows } = await db.query("SELECT 1 FROM storage.objects WHERE name = $1", [pub]);
    expect(rows).toHaveLength(0);
  });

  it("only lets a member upload into their own folder", async () => {
    await db.asUser(bob);
    await db.query("INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('documents', $1, $2)", [`${bob}/x.pdf`, bob]);
    await expectDenied(
      db.query("INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('documents', $1, $2)", [`${alice}/x.pdf`, bob]),
      /row-level security/,
    );
  });

  it("stops a member from publishing their own document by UPDATE", async () => {
    await addDoc(bob, "flyer.pdf", "private");
    await db.asUser(bob);
    await expectDenied(
      db.query("UPDATE public.documents SET visibility = 'public' WHERE created_by = $1", [bob]),
      /row-level security/,
    );
    await db.query("UPDATE public.documents SET name = 'renamed.pdf' WHERE created_by = $1", [bob]);
  });

  it("lets e_board publish, and blocks reassigning the creator", async () => {
    await addDoc(bob, "flyer.pdf", "private");
    await db.asUser(eboard);
    await db.query("UPDATE public.documents SET visibility = 'public' WHERE created_by = $1", [bob]);
    await expectDenied(db.query("UPDATE public.documents SET created_by = $1 WHERE created_by = $2", [eboard, bob]), /creator/);
  });

  it("keeps delete rights to creator and officers", async () => {
    await addDoc(alice, "a.pdf", "public");
    await db.asUser(bob);
    expect((await db.query("DELETE FROM public.documents WHERE created_by = $1 RETURNING 1", [alice])).rows).toHaveLength(0);
    await db.asUser(alice);
    expect((await db.query("DELETE FROM public.documents WHERE created_by = $1 RETURNING 1", [alice])).rows).toHaveLength(1);
  });
});
