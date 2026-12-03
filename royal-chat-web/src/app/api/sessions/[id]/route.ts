import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

export async function DELETE(req: Request, ctx: RouteContext<"/api/sessions/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  await pool.query("DELETE FROM sessions WHERE user_id = $1 AND token_hash = $2", [me.id, id]);
  return json({ ok: true });
}
