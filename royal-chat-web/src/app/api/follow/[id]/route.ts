import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { addChat, getLive } from "@/server/lives";
import { pool } from "@/server/db";
import { UUID, isBlocked } from "@/server/conv";
import { notifyUsers } from "@/server/notify";

// Follow someone: you see their statuses and get told when they go live.
export async function PUT(req: Request, ctx: RouteContext<"/api/follow/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`follow:${me.id}`, 200)) return fail("Slow down a little.", 429);
  const { id } = await ctx.params;
  if (!UUID.test(id) || id === me.id) return fail("Pick someone else.");
  if (!(await pool.query("SELECT 1 FROM users WHERE id = $1", [id])).rowCount) return fail("No such user.", 404);
  if (await isBlocked(me.id, id)) return fail("You can't follow this person.", 403);
  const r = await pool.query("INSERT INTO follows (follower_id, followee_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1", [me.id, id]);
  // Following from inside a live: tell the room.
  const liveId = (await readJson(req))?.liveId;
  const live = typeof liveId === "string" ? getLive(liveId) : null;
  if (live && live.host.id === id && r.rowCount) addChat(live, { kind: "follow", user: me.id, name: me.displayName, text: "followed" });
  if (r.rowCount) void notifyUsers([id], "New follower", `${me.displayName} started following you`, "", false).catch(() => {});
  return json({ following: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/follow/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  await pool.query("DELETE FROM follows WHERE follower_id = $1 AND followee_id = $2", [me.id, id]);
  return json({ following: false });
}
