import { PGlite } from "@electric-sql/pglite";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";

const ROOT = resolve(__dirname, "../../..");
const MIGRATIONS_DIR = join(ROOT, "supabase/migrations");
const FIXTURES_DIR = join(ROOT, "supabase/tests/fixtures");
const CACHE_DIR = join(ROOT, "node_modules/.cache/test-db");

// Latest version recorded in the live project's migration history. Everything
// newer is "pending" and is applied on top of the live-baseline snapshot.
export const LIVE_LATEST_VERSION = "20261007163127";

export function pendingMigrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .filter((f) => f.slice(0, 14) > LIVE_LATEST_VERSION)
    .sort();
}

export type Db = PGlite & {
  asUser: (userId: string) => Promise<void>;
  asAnon: () => Promise<void>;
  asService: () => Promise<void>;
  asSuperuser: () => Promise<void>;
  createUser: (opts?: { role?: string; fullName?: string; email?: string; phone?: string; noChapter?: boolean }) => Promise<string>;
};

async function buildDb(files: string[]): Promise<PGlite> {
  const pg = new PGlite();
  for (const file of files) {
    try {
      await pg.exec(readFileSync(file, "utf8"));
    } catch (e) {
      throw new Error(`Migration ${basename(file)} failed: ${(e as Error).message}`);
    }
  }
  return pg;
}

/**
 * Every test gets its own database, but applying all the SQL takes seconds.
 * The first one built is saved under a name made from the SQL itself, and the
 * rest are copies of it. Changing any file changes the name.
 */
async function freshDb(files: string[]): Promise<PGlite> {
  const hash = createHash("sha256");
  for (const file of files) hash.update(basename(file)).update(readFileSync(file));
  const saved = join(CACHE_DIR, `${hash.digest("hex").slice(0, 32)}.tar`);
  if (!existsSync(saved)) {
    const pg = await buildDb(files);
    const dump = Buffer.from(await (await pg.dumpDataDir("none")).arrayBuffer());
    await pg.close();
    mkdirSync(CACHE_DIR, { recursive: true });
    // Written aside and moved, so a parallel run never reads half a file.
    const partial = `${saved}.${randomUUID()}`;
    writeFileSync(partial, dump);
    renameSync(partial, saved);
    for (const old of readdirSync(CACHE_DIR)) if (old.endsWith(".tar") && join(CACHE_DIR, old) !== saved) rmSync(join(CACHE_DIR, old), { force: true });
  }
  return PGlite.create({ loadDataDir: new Blob([readFileSync(saved)]) });
}

export async function createDb(options: { applyPending?: boolean } = {}): Promise<Db> {
  const { applyPending = true } = options;
  const pg = await freshDb([
    join(FIXTURES_DIR, "supabase_stubs.sql"),
    join(FIXTURES_DIR, "live_baseline.sql"),
    ...(applyPending ? pendingMigrationFiles().map((f) => join(MIGRATIONS_DIR, f)) : []),
  ]);

  const db = pg as Db;

  const setClaims = async (claims: Record<string, string> | null) => {
    await pg.query("RESET ROLE");
    await pg.query("SELECT set_config('request.jwt.claims', $1, false)", [claims ? JSON.stringify(claims) : ""]);
  };

  db.asUser = async (userId) => {
    await setClaims({ sub: userId, role: "authenticated" });
    await pg.query("SET ROLE authenticated");
  };
  db.asAnon = async () => {
    await setClaims({ role: "anon" });
    await pg.query("SET ROLE anon");
  };
  db.asService = async () => {
    await setClaims({ role: "service_role" });
    await pg.query("SET ROLE service_role");
  };
  db.asSuperuser = async () => {
    await setClaims(null);
  };
  db.createUser = async ({ role = "member", fullName, email, phone, noChapter } = {}) => {
    await db.asSuperuser();
    const id = randomUUID();
    const mail = email ?? `${id.slice(0, 8)}@example.test`;
    await pg.query("INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, $3)", [
      id,
      mail,
      JSON.stringify({ full_name: fullName ?? `User ${id.slice(0, 4)}` }),
    ]);
    if (phone) await pg.query("UPDATE public.profiles SET phone = $1 WHERE user_id = $2", [phone, id]);
    // New accounts join no chapter by themselves; most tests want a member.
    if (applyPending && !noChapter) {
      await pg.query(
        "INSERT INTO public.chapter_memberships (chapter_id, user_id) SELECT id, $1 FROM public.chapters WHERE settings->>'is_default' = 'true' ON CONFLICT DO NOTHING",
        [id],
      );
    }
    if (role !== "member") {
      await pg.query("UPDATE public.user_roles SET role = $1::public.app_role WHERE user_id = $2", [role, id]);
    }
    return id;
  };

  return db;
}

export async function expectDenied(promise: Promise<unknown>, pattern?: RegExp): Promise<string> {
  try {
    await promise;
  } catch (e) {
    const message = (e as Error).message;
    if (pattern && !pattern.test(message)) {
      throw new Error(`Expected error matching ${pattern} but got: ${message}`);
    }
    return message;
  }
  throw new Error("Expected the operation to be rejected, but it succeeded");
}
