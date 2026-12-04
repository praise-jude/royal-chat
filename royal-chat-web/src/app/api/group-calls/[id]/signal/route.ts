import { fail, getUser, json, readJson } from "@/server/auth";
import { addSignal, getRoom } from "@/server/groupcalls";

// Hand-shake messages between two people in the same call. Only people inside the call can send or receive them.
export async function POST(req: Request, ctx: RouteContext<"/api/group-calls/[id]/signal">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const r = getRoom(id);
  if (!r || !r.parts.has(me.id)) return fail("You are not in this call.", 403);
  const b = await readJson(req);
  const to = String(b?.to ?? "");
  if (!r.parts.has(to) || to === me.id) return json({ ok: true });
  if (JSON.stringify(b?.data ?? "").length > 20000) return fail("Too large.", 413);
  addSignal(r, me.id, to, b?.data);
  return json({ ok: true });
}
