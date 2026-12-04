import { copyFile, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "gallery");

// Use one of my gallery pictures as my profile picture (the small round photo everyone sees next to my name).
export async function POST(req: Request, ctx: RouteContext<"/api/me/gallery/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const r = await pool.query("SELECT mime FROM profile_photos WHERE id = $1 AND user_id = $2", [id, me.id]);
  if (!r.rowCount) return fail("Not found.", 404);
  const avatars = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "avatars");
  await mkdir(avatars, { recursive: true });
  await copyFile(path.join(DIR, id), path.join(avatars, me.id));
  await writeFile(path.join(avatars, me.id + ".type"), r.rows[0].mime);
  const v = await pool.query("UPDATE users SET avatar_v = avatar_v + 1 WHERE id = $1 RETURNING avatar_v", [me.id]);
  return json({ avatarV: v.rows[0].avatar_v });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/me/gallery/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const r = await pool.query("DELETE FROM profile_photos WHERE id = $1 AND user_id = $2 RETURNING id", [id, me.id]);
  if (!r.rowCount) return fail("Not found.", 404);
  await unlink(path.join(DIR, id)).catch(() => {});
  return json({ ok: true });
}
