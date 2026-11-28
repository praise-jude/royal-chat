import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { setTyping } from "@/server/typing";

// Clients call this while the user types (at most every ~2s). The other person sees "typing…" for 4 seconds.
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/typing">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Conversation not found.", 404);
  const ok = await pool.query("SELECT 1 FROM conversations WHERE id = $1 AND (user_a = $2 OR user_b = $2)", [id, me.id]);
  if (!ok.rowCount) return fail("Conversation not found.", 404);
  setTyping(id, me.id);
  return json({ ok: true });
}
