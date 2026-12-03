import { unlink } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "gallery");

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
