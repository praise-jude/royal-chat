import { fail, getUser, json } from "@/server/auth";
import { getRoom } from "@/server/groupcalls";

// "No thanks": stop ringing me for this call.
export async function POST(req: Request, ctx: RouteContext<"/api/group-calls/[id]/decline">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  getRoom((await ctx.params).id)?.declined.add(me.id);
  return json({ ok: true });
}
