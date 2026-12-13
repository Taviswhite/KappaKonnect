import { beforeEach, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("FUNC-1 / SEC-9 channel membership and access", () => {
  let db: Db;
  let owner: string;
  let member: string;
  let intruder: string;
  let admin: string;
  let eboard: string;
  let privateChannel: string;
  let publicChannel: string;

  beforeEach(async () => {
    db = await createDb();
    owner = await db.createUser();
    member = await db.createUser();
    intruder = await db.createUser();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });

    await db.asUser(owner);
    privateChannel = (
      await db.query<{ id: string }>(
        "INSERT INTO public.channels (name, is_private, created_by) VALUES ('board', true, $1) RETURNING id",
        [owner],
      )
    ).rows[0].id;
    publicChannel = (
      await db.query<{ id: string }>(
        "INSERT INTO public.channels (name, is_private, created_by) VALUES ('general', false, $1) RETURNING id",
        [owner],
      )
    ).rows[0].id;
    await db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [privateChannel, member]);
    await db.query("INSERT INTO public.messages (channel_id, user_id, content) VALUES ($1, $2, 'secret plans')", [
      privateChannel,
      owner,
    ]);
  });

  it("lists channels without the live policy recursion error", async () => {
    await db.asUser(intruder);
    const { rows } = await db.query<{ name: string }>("SELECT name FROM public.channels ORDER BY name");
    expect(rows.map((r) => r.name)).toEqual(["general"]);
  });

  it("lets an added member read and post in a private channel", async () => {
    await db.asUser(member);
    const { rows } = await db.query("SELECT content FROM public.messages WHERE channel_id = $1", [privateChannel]);
    expect(rows).toHaveLength(1);
    await db.query("INSERT INTO public.messages (channel_id, user_id, content) VALUES ($1, $2, 'ack')", [
      privateChannel,
      member,
    ]);
  });

  it("blocks self-enrollment into a private channel", async () => {
    await db.asUser(intruder);
    await expectDenied(
      db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [privateChannel, intruder]),
      /row-level security/,
    );
    const { rows } = await db.query("SELECT 1 FROM public.messages WHERE channel_id = $1", [privateChannel]);
    expect(rows).toHaveLength(0);
  });

  it("blocks non-members from posting into a private channel", async () => {
    await db.asUser(intruder);
    await expectDenied(
      db.query("INSERT INTO public.messages (channel_id, user_id, content) VALUES ($1, $2, 'spam')", [
        privateChannel,
        intruder,
      ]),
      /row-level security/,
    );
  });

  it("blocks posting as someone else", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query("INSERT INTO public.messages (channel_id, user_id, content) VALUES ($1, $2, 'forged')", [
        privateChannel,
        owner,
      ]),
      /row-level security/,
    );
  });

  it("allows joining a public channel yourself but not adding others", async () => {
    await db.asUser(intruder);
    await db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [publicChannel, intruder]);
    await expectDenied(
      db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [publicChannel, member]),
      /row-level security/,
    );
  });

  it("does not let a member add other people to a private channel", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [privateChannel, intruder]),
      /row-level security/,
    );
  });

  it("lets admins and e_board manage membership, and see private channel metadata but not messages", async () => {
    for (const officer of [admin, eboard]) {
      await db.asUser(officer);
      const ch = await db.query("SELECT name FROM public.channels WHERE id = $1", [privateChannel]);
      expect(ch.rows).toHaveLength(1);
      const msgs = await db.query("SELECT 1 FROM public.messages WHERE channel_id = $1", [privateChannel]);
      expect(msgs.rows).toHaveLength(0);
    }
    await db.asUser(admin);
    await db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [privateChannel, intruder]);
    await db.asUser(intruder);
    expect((await db.query("SELECT 1 FROM public.messages WHERE channel_id = $1", [privateChannel])).rows).toHaveLength(1);
  });

  it("lets a member leave, after which access is gone", async () => {
    await db.asUser(member);
    await db.query("DELETE FROM public.channel_members WHERE channel_id = $1 AND user_id = $2", [privateChannel, member]);
    expect((await db.query("SELECT 1 FROM public.messages WHERE channel_id = $1", [privateChannel])).rows).toHaveLength(0);
    expect((await db.query("SELECT 1 FROM public.channels WHERE id = $1", [privateChannel])).rows).toHaveLength(0);
  });

  it("lets the creator remove a member; a member cannot remove someone else", async () => {
    await db.asUser(owner);
    await db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [privateChannel, intruder]);
    await db.asUser(member);
    const removed = await db.query("DELETE FROM public.channel_members WHERE channel_id = $1 AND user_id = $2 RETURNING 1", [
      privateChannel,
      intruder,
    ]);
    expect(removed.rows).toHaveLength(0);
    await db.asUser(owner);
    const byOwner = await db.query("DELETE FROM public.channel_members WHERE channel_id = $1 AND user_id = $2 RETURNING 1", [
      privateChannel,
      intruder,
    ]);
    expect(byOwner.rows).toHaveLength(1);
  });

  it("prevents moving a membership row to another channel", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query("UPDATE public.channel_members SET channel_id = $1 WHERE user_id = $2", [publicChannel, member]),
      /permission denied/,
    );
    await db.query("UPDATE public.channel_members SET last_read_at = now() WHERE user_id = $1", [member]);
  });

  it("prevents moving a message to another channel or re-attributing it", async () => {
    await db.asUser(owner);
    await expectDenied(
      db.query("UPDATE public.messages SET channel_id = $1 WHERE channel_id = $2", [publicChannel, privateChannel]),
      /permission denied/,
    );
    await expectDenied(db.query("UPDATE public.messages SET user_id = $1", [member]), /permission denied/);
    await db.query("UPDATE public.messages SET content = 'edited' WHERE user_id = $1", [owner]);
  });

  it("lets the creator edit and pin, but not reassign ownership", async () => {
    await db.asUser(owner);
    await db.query("UPDATE public.channels SET name = 'board-2026', is_pinned = true WHERE id = $1", [privateChannel]);
    await expectDenied(db.query("UPDATE public.channels SET created_by = $1 WHERE id = $2", [member, privateChannel]), /creator/);
  });

  it("stops members from editing or deleting a channel they did not create", async () => {
    await db.asUser(member);
    const upd = await db.query("UPDATE public.channels SET name = 'hijacked' WHERE id = $1 RETURNING 1", [privateChannel]);
    expect(upd.rows).toHaveLength(0);
    const del = await db.query("DELETE FROM public.channels WHERE id = $1 RETURNING 1", [privateChannel]);
    expect(del.rows).toHaveLength(0);
  });

  it("requires channel creation to be attributed to the caller", async () => {
    await db.asUser(eboard);
    await expectDenied(
      db.query("INSERT INTO public.channels (name, is_private, created_by) VALUES ('x', true, $1)", [owner]),
      /row-level security/,
    );
  });

  it("denies anon entirely", async () => {
    await db.asAnon();
    await expectDenied(db.query("SELECT public.can_access_channel($1)", [publicChannel]), /permission denied/);
    const { rows } = await db.query("SELECT 1 FROM public.channels");
    expect(rows).toHaveLength(0);
  });
});

describe("FUNC-2 chat attachments storage", () => {
  let db: Db;
  let owner: string;
  let member: string;
  let intruder: string;
  let channel: string;

  beforeEach(async () => {
    db = await createDb();
    owner = await db.createUser();
    member = await db.createUser();
    intruder = await db.createUser();
    await db.asUser(owner);
    channel = (
      await db.query<{ id: string }>(
        "INSERT INTO public.channels (name, is_private, created_by) VALUES ('board', true, $1) RETURNING id",
        [owner],
      )
    ).rows[0].id;
    await db.query("INSERT INTO public.channel_members (channel_id, user_id) VALUES ($1, $2)", [channel, member]);
  });

  const upload = (uploader: string, channelId: string, file = "a.pdf") =>
    db.query("INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('chat-attachments', $1, $2)", [
      `${channelId}/${uploader}/${file}`,
      uploader,
    ]);

  it("creates the bucket as private", async () => {
    await db.asSuperuser();
    const { rows } = await db.query<{ public: boolean }>("SELECT public FROM storage.buckets WHERE id = 'chat-attachments'");
    expect(rows[0].public).toBe(false);
  });

  it("lets members upload into their own folder and other members read it", async () => {
    await db.asUser(member);
    await upload(member, channel);
    await db.asUser(owner);
    const { rows } = await db.query("SELECT name FROM storage.objects WHERE bucket_id = 'chat-attachments'");
    expect(rows).toHaveLength(1);
  });

  it("blocks non-members from reading, listing, or uploading", async () => {
    await db.asUser(member);
    await upload(member, channel);
    await db.asUser(intruder);
    expect((await db.query("SELECT 1 FROM storage.objects WHERE bucket_id = 'chat-attachments'")).rows).toHaveLength(0);
    await expectDenied(upload(intruder, channel), /row-level security/);
  });

  it("blocks uploading into someone else's folder or a malformed path", async () => {
    await db.asUser(member);
    await expectDenied(upload(owner, channel), /row-level security/);
    await expectDenied(
      db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('chat-attachments', $1)", [`not-a-uuid/${member}/x.pdf`]),
      /row-level security/,
    );
  });

  it("rejects a message that points at another user's upload or another channel", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query(
        "INSERT INTO public.messages (channel_id, user_id, content, attachment_path) VALUES ($1, $2, '', $3)",
        [channel, member, `${channel}/${owner}/a.pdf`],
      ),
      /messages_attachment_path_scoped/,
    );
    await db.query("INSERT INTO public.messages (channel_id, user_id, content, attachment_path, attachment_name) VALUES ($1, $2, '', $3, 'a.pdf')", [
      channel,
      member,
      `${channel}/${member}/a.pdf`,
    ]);
  });

  it("does not allow editing attachment columns after posting", async () => {
    await db.asUser(member);
    await db.query("INSERT INTO public.messages (channel_id, user_id, content) VALUES ($1, $2, 'x')", [channel, member]);
    await expectDenied(db.query("UPDATE public.messages SET attachment_path = 'x'"), /permission denied/);
  });
});
