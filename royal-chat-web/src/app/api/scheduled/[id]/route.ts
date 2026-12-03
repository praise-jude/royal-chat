import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Cancel a scheduled message that hasn't been sent yet.
export async function DELETE(req: Request, ctx: RouteContext<"/api/scheduled/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return fail("Not found.", 404);
  const r = await pool.query("UPDATE scheduled_messages SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'pending' RETURNING id", [id, me.id]);
  return r.rowCount ? json({ ok: true }) : fail("That message was already sent or cancelled.", 404);
}
