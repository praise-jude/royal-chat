import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "avatars");
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Set my profile photo (JPEG / PNG / WebP up to 2 MB, sent as the raw request body).
export async function PUT(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!TYPES[type]) return fail("Use a JPEG, PNG or WebP photo.", 415);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > 2 * 1024 * 1024) return fail("Photo must be under 2 MB.", 413);
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, me.id), buf);
  const r = await pool.query("UPDATE users SET avatar_v = avatar_v + 1 WHERE id = $1 RETURNING avatar_v", [me.id]);
  await writeFile(path.join(DIR, me.id + ".type"), type);
  return json({ avatarV: r.rows[0].avatar_v });
}

export async function DELETE(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  await unlink(path.join(DIR, me.id)).catch(() => {});
  await pool.query("UPDATE users SET avatar_v = 0 WHERE id = $1", [me.id]);
  return json({ avatarV: 0 });
}
