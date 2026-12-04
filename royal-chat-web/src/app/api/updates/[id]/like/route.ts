import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { notifyUsers } from "@/server/notify";
import { CAN_SEE } from "@/server/status";

async function target(req: Request, ctx: RouteContext<"/api/updates/[id]/like">) {
  const me = await getUser(req);
  if (!me) return { err: fail("Not signed in.", 401) };
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return { err: fail("Status not found.", 404) };
  const s = (await pool.query(`SELECT s.id, s.user_id FROM statuses s WHERE s.id = $2 AND s.created_at > now() - interval '24 hours' AND (NOT s.hidden OR s.user_id = $1) AND ${CAN_SEE}`, [me.id, id])).rows[0];
  if (!s) return { err: fail("Status not found.", 404) };
  return { me, id, owner: s.user_id as string };
}

// Like a status (the owner gets a notification the first time).
export async function PUT(req: Request, ctx: RouteContext<"/api/updates/[id]/like">) {
  const t = await target(req, ctx);
  if (t.err) return t.err;
  const r = await pool.query("INSERT INTO status_likes (status_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1", [t.id, t.me!.id]);
  if (r.rowCount && t.owner !== t.me!.id) void notifyUsers([t.owner], "Someone liked your status", `${t.me!.displayName} liked your status ❤️`, "", false).catch(() => {});
  const n = (await pool.query("SELECT count(*)::int AS n FROM status_likes WHERE status_id = $1", [t.id])).rows[0].n;
  return json({ liked: true, likes: n });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/updates/[id]/like">) {
  const t = await target(req, ctx);
  if (t.err) return t.err;
  await pool.query("DELETE FROM status_likes WHERE status_id = $1 AND user_id = $2", [t.id, t.me!.id]);
  const n = (await pool.query("SELECT count(*)::int AS n FROM status_likes WHERE status_id = $1", [t.id])).rows[0].n;
  return json({ liked: false, likes: n });
}
