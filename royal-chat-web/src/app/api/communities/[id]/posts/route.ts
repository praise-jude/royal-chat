import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { moderate, postingBlock } from "@/server/moderation";

const UUID = /^[0-9a-f-]{36}$/i;

async function isMember(id: string, userId: string) {
  if (!UUID.test(id)) return false;
  const r = await pool.query("SELECT 1 FROM community_members WHERE community_id = $1 AND user_id = $2", [id, userId]);
  return !!r.rowCount;
}

// Posts are visible to members only.
export async function GET(req: Request, ctx: RouteContext<"/api/communities/[id]/posts">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await isMember(id, me.id))) return fail("Join this community to see its posts.", 403);
  const { rows } = await pool.query(
    `SELECT p.id, p.body, p.created_at, u.username, u.display_name
     FROM community_posts p JOIN users u ON u.id = p.author_id
     WHERE p.community_id = $1 AND (NOT p.hidden OR p.author_id = $2) ORDER BY p.id DESC LIMIT 100`,
    [id, me.id],
  );
  return json({
    posts: rows.map((r) => ({
      id: Number(r.id),
      body: r.body,
      at: r.created_at,
      author: { username: r.username, displayName: r.display_name },
    })),
  });
}

export async function POST(req: Request, ctx: RouteContext<"/api/communities/[id]/posts">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await isMember(id, me.id))) return fail("Join this community to post.", 403);
  const body = await readJson(req);
  const text = String(body?.body ?? "").trim();
  if (text.length < 1 || text.length > 2000) return fail("Post must be 1-2000 characters.");
  const blocked = await postingBlock(me.id);
  if (blocked) return fail(blocked, 403);
  const { rows } = await pool.query(
    "INSERT INTO community_posts (community_id, author_id, body) VALUES ($1, $2, $3) RETURNING id, created_at",
    [id, me.id, text],
  );
  const g = await moderate(me.id, "community", text, { ref: String(rows[0].id) });
  return json(
    {
      warning: g.warning,
      hidden: g.hidden,
      post: {
        id: Number(rows[0].id),
        body: text,
        at: rows[0].created_at,
        author: { username: me.username, displayName: me.displayName },
      },
    },
    201,
  );
}
