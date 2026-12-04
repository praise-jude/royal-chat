import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

export async function DELETE(req: Request, ctx: RouteContext<"/api/broadcasts/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("List not found.", 404);
  await pool.query("DELETE FROM broadcast_lists WHERE id = $1 AND owner_id = $2", [id, me.id]);
  return json({ ok: true });
}
