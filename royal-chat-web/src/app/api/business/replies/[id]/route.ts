import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

export async function DELETE(req: Request, ctx: RouteContext<"/api/business/replies/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return fail("Not found.", 404);
  await pool.query("DELETE FROM quick_replies WHERE id = $1 AND user_id = $2", [id, me.id]);
  return json({ ok: true });
}
