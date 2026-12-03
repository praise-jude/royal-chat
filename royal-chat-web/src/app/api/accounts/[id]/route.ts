import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// Remove a linked account (both directions). It stays signed in nowhere through here.
export async function DELETE(req: Request, ctx: RouteContext<"/api/accounts/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  await pool.query("DELETE FROM account_links WHERE (user_id = $1 AND linked_id = $2) OR (user_id = $2 AND linked_id = $1)", [me.id, id]);
  return json({ ok: true });
}
