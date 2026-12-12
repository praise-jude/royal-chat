import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { moderate, postingBlock } from "@/server/moderation";
import { postId, postVisible, visibleAuthor } from "@/server/posts";

export async function GET(req: Request, ctx: RouteContext<"/api/posts/[id]/comments">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = postId((await ctx.params).id);
  if (!id || !(await postVisible(me.id, id))) return fail("Not found.", 404);
  const { rows } = await pool.query(
    `SELECT c.id, c.body, c.created_at, u.id AS user_id, u.display_name, u.avatar_v, u.verified
     FROM post_comments c JOIN users u ON u.id = c.user_id
     WHERE c.post_id = $2 AND (NOT c.hidden OR c.user_id = $1) AND ${visibleAuthor("c.user_id")}
     ORDER BY c.id DESC LIMIT 100`,
    [me.id, id],
  );
  return json({
    comments: rows.reverse().map((r) => ({ id: Number(r.id), body: r.body, at: r.created_at, mine: r.user_id === me.id, author: { id: r.user_id, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified } })),
  });
}

export async function POST(req: Request, ctx: RouteContext<"/api/posts/[id]/comments">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = postId((await ctx.params).id);
  if (!id || !(await postVisible(me.id, id))) return fail("Not found.", 404);
  const text = String((await readJson(req))?.body ?? "").trim();
  if (text.length < 1 || text.length > 1000) return fail("Comments must be 1-1000 characters.");
  const blocked = await postingBlock(me.id);
  if (blocked) return fail(blocked, 403);
  if (tooMany(`comment:${me.id}`, 80)) return fail("You're commenting too fast. Try again in a few minutes.", 429);
  const r = await pool.query("INSERT INTO post_comments (post_id, user_id, body) VALUES ($1, $2, $3) RETURNING id", [id, me.id, text]);
  const g = await moderate(me.id, "comment", text, { ref: String(r.rows[0].id) });
  return json({ id: Number(r.rows[0].id), warning: g.warning }, 201);
}
