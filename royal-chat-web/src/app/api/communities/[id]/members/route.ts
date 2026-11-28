import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(req: Request, ctx: RouteContext<"/api/communities/[id]/members">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Community not found.", 404);
  const exists = await pool.query("SELECT 1 FROM communities WHERE id = $1", [id]);
  if (!exists.rowCount) return fail("Community not found.", 404);
  await pool.query("INSERT INTO community_members (community_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [id, me.id]);
  return json({ joined: true });
}

// Leave. The owner cannot leave their own community (it would be left without anyone in charge).
export async function DELETE(req: Request, ctx: RouteContext<"/api/communities/[id]/members">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Community not found.", 404);
  const owner = await pool.query("SELECT 1 FROM communities WHERE id = $1 AND owner_id = $2", [id, me.id]);
  if (owner.rowCount) return fail("The owner can't leave their own community.", 409);
  await pool.query("DELETE FROM community_members WHERE community_id = $1 AND user_id = $2", [id, me.id]);
  return json({ joined: false });
}
