import { unlink } from "node:fs/promises";
import path from "node:path";
import { audit, fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";
import { dropFromQueue } from "@/server/radio";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "music");

// Remove a song: its uploader can, and so can admins (for example when someone reports a song they don't have rights to).
export async function DELETE(req: Request, ctx: RouteContext<"/api/music/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Song not found.", 404);
  const isAdmin = !!(await pool.query("SELECT 1 FROM users WHERE id = $1 AND is_admin", [me.id])).rowCount;
  const r = await pool.query("DELETE FROM music_tracks WHERE id = $1 AND (uploader_id = $2 OR $3) RETURNING uploader_id, title", [id, me.id, isAdmin]);
  if (!r.rowCount) return fail("Song not found.", 404);
  await unlink(path.join(DIR, id)).catch(() => {});
  dropFromQueue(id);
  if (isAdmin && r.rows[0].uploader_id !== me.id) await audit(me.id, "music-remove", r.rows[0].uploader_id, r.rows[0].title);
  return json({ ok: true });
}
