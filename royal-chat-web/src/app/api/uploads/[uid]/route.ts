import { open, rename, unlink, stat, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID, membership } from "@/server/conv";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");
const MAX_CHUNK = 8 * 1024 * 1024;

async function mine(req: Request, ctx: RouteContext<"/api/uploads/[uid]">) {
  const me = await getUser(req);
  if (!me) return { err: fail("Not signed in.", 401) };
  const { uid } = await ctx.params;
  if (!UUID.test(uid)) return { err: fail("Upload not found.", 404) };
  const s = (await pool.query("SELECT * FROM upload_sessions WHERE id = $1 AND user_id = $2", [uid, me.id])).rows[0];
  if (!s) return { err: fail("Upload not found.", 404) };
  return { me, s, tmp: path.join(UPLOAD_DIR, `tmp-${uid}`) };
}

// Where did this upload get to? Used to resume after a dropped connection.
export async function GET(req: Request, ctx: RouteContext<"/api/uploads/[uid]">) {
  const m = await mine(req, ctx);
  if (m.err) return m.err;
  return json({ received: Number(m.s.received), size: Number(m.s.size), done: !!m.s.attachment_id });
}

// Send the next piece: PUT ?offset=N with the raw bytes. N must equal what the server already has.
export async function PUT(req: Request, ctx: RouteContext<"/api/uploads/[uid]">) {
  const m = await mine(req, ctx);
  if (m.err) return m.err;
  const { me, s, tmp } = m as { me: { id: string }; s: Record<string, unknown>; tmp: string };
  if (s.attachment_id) return fail("This upload is already finished.", 409);
  if (!(await membership(s.conversation_id as string, me.id))) return fail("Conversation not found.", 404);
  const offset = Number(new URL(req.url).searchParams.get("offset"));
  const received = Number(s.received);
  const size = Number(s.size);
  if (!Number.isSafeInteger(offset) || offset !== received) return json({ error: "Wrong position. Resume from the server's offset.", received }, 409);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > MAX_CHUNK) return fail("Send pieces of up to 8 MB.", 413);
  if (received + buf.length > size) return fail("That is more data than the file size you announced.", 400);

  await mkdir(UPLOAD_DIR, { recursive: true });
  const fh = await open(tmp, "a", 0o600);
  try {
    await fh.write(buf);
  } finally {
    await fh.close();
  }
  const now = received + buf.length;
  await pool.query("UPDATE upload_sessions SET received = $2 WHERE id = $1", [s.id, now]);
  if (now < size) return json({ received: now, done: false });

  // Finished: check the size on disk, then publish it as a normal attachment.
  const onDisk = await stat(tmp).then((x) => x.size).catch(() => -1);
  if (onDisk !== size) {
    await unlink(tmp).catch(() => {});
    await pool.query("DELETE FROM upload_sessions WHERE id = $1", [s.id]);
    return fail("The upload was damaged. Start it again.", 422);
  }
  const fileId = randomUUID();
  await rename(tmp, path.join(UPLOAD_DIR, fileId));
  await pool.query("INSERT INTO attachments (id, conversation_id, uploader_id, name, mime, size, duration_ms) VALUES ($1, $2, $3, $4, $5, $6, $7)", [fileId, s.conversation_id, me.id, s.name, s.mime, size, s.duration_ms]);
  await pool.query("UPDATE upload_sessions SET attachment_id = $2 WHERE id = $1", [s.id, fileId]);
  return json({ received: size, done: true, attachment: { id: fileId, name: s.name, mime: s.mime, size, durationMs: s.duration_ms } }, 201);
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/uploads/[uid]">) {
  const m = await mine(req, ctx);
  if (m.err) return m.err;
  const { s, tmp } = m as { s: Record<string, unknown>; tmp: string };
  if (!s.attachment_id) await unlink(tmp).catch(() => {});
  await pool.query("DELETE FROM upload_sessions WHERE id = $1", [s.id]);
  return json({ ok: true });
}
