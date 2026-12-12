import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { postId } from "@/server/posts";

// Delete a comment: its author, the author of the post, or an admin.
export async function DELETE(req: Request, ctx: RouteContext<"/api/posts/[id]/comments/[cid]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const p = await ctx.params;
  const id = postId(p.id);
  const cid = postId(p.cid);
  if (!id || !cid) return fail("Not found.", 404);
  const r = await pool.query(
    `DELETE FROM post_comments c USING posts p WHERE c.id = $2 AND c.post_id = $1 AND p.id = c.post_id
     AND (c.user_id = $3 OR p.user_id = $3 OR EXISTS (SELECT 1 FROM users WHERE id = $3 AND is_admin))`,
    [id, cid, me.id],
  );
  if (!r.rowCount) return fail("Not found.", 404);
  return json({ ok: true });
}
