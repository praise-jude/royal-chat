import { unlink } from "node:fs/promises";
import path from "node:path";
import { audit, fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { POST_PHOTOS, postId } from "@/server/posts";

// Delete a post: its author, or an admin.
export async function DELETE(req: Request, ctx: RouteContext<"/api/posts/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = postId((await ctx.params).id);
  if (!id) return fail("Not found.", 404);
  const admin = !!(await pool.query("SELECT 1 FROM users WHERE id = $1 AND is_admin", [me.id])).rowCount;
  // Plain reposts have nothing of their own to show once the original is gone.
  await pool.query("DELETE FROM posts WHERE repost_of = $1 AND is_repost AND body = '' AND EXISTS (SELECT 1 FROM posts p WHERE p.id = $1 AND (p.user_id = $2 OR $3))", [id, me.id, admin]);
  const r = await pool.query("DELETE FROM posts WHERE id = $1 AND (user_id = $2 OR $3) RETURNING user_id, photo_mime", [id, me.id, admin]);
  if (!r.rowCount) return fail("Not found.", 404);
  if (r.rows[0].photo_mime) await unlink(path.join(POST_PHOTOS, String(id))).catch(() => {});
  if (r.rows[0].user_id !== me.id) await audit(me.id, "post-delete", r.rows[0].user_id, `#${id}`);
  return json({ ok: true });
}
