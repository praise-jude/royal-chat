import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Who saw my status and when (and who liked it). Only the owner can see this.
export async function GET(req: Request, ctx: RouteContext<"/api/updates/[id]/viewers">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return fail("Status not found.", 404);
  if (!(await pool.query("SELECT 1 FROM statuses WHERE id = $1 AND user_id = $2", [id, me.id])).rowCount) return fail("Status not found.", 404);
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.avatar_v, u.verified, v.viewed_at, l.created_at AS liked_at
     FROM status_views v JOIN users u ON u.id = v.viewer_id
     LEFT JOIN status_likes l ON l.status_id = v.status_id AND l.user_id = v.viewer_id
     WHERE v.status_id = $1 AND v.viewer_id <> $2 ORDER BY v.viewed_at DESC`,
    [id, me.id],
  );
  return json({ viewers: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified, at: r.viewed_at, likedAt: r.liked_at })) });
}
