import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// Block someone: they can't message or call me, and I can't message or call them.
export async function PUT(req: Request, ctx: RouteContext<"/api/blocks/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id) || id === me.id) return fail("Can't block that person.");
  const ok = await pool.query("INSERT INTO blocks (user_id, blocked_id) SELECT $1, id FROM users WHERE id = $2 ON CONFLICT DO NOTHING RETURNING 1", [me.id, id]);
  if (!ok.rowCount && !(await pool.query("SELECT 1 FROM blocks WHERE user_id = $1 AND blocked_id = $2", [me.id, id])).rowCount) return fail("No such user.", 404);
  return json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/blocks/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  await pool.query("DELETE FROM blocks WHERE user_id = $1 AND blocked_id = $2", [me.id, id]);
  return json({ ok: true });
}
