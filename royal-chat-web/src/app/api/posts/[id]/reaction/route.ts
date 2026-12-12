import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { KINDS, postId, postVisible } from "@/server/posts";

// Set (or clear, with kind: null) my one reaction on a post.
export async function PUT(req: Request, ctx: RouteContext<"/api/posts/[id]/reaction">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = postId((await ctx.params).id);
  if (!id || !(await postVisible(me.id, id))) return fail("Not found.", 404);
  const b = await readJson(req);
  const kind = b?.kind == null ? null : String(b.kind);
  if (kind === null) await pool.query("DELETE FROM post_reactions WHERE post_id = $1 AND user_id = $2", [id, me.id]);
  else {
    if (!KINDS.includes(kind)) return fail("That reaction isn't supported.");
    await pool.query("INSERT INTO post_reactions (post_id, user_id, kind) VALUES ($1, $2, $3) ON CONFLICT (post_id, user_id) DO UPDATE SET kind = $3, created_at = now()", [id, me.id, kind]);
  }
  return json({ ok: true });
}
