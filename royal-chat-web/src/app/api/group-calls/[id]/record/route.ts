import { fail, getUser, json, readJson } from "@/server/auth";
import { getRoom } from "@/server/groupcalls";

// Recording a group call needs everyone's permission.
// start: I want to record (everyone in the call is asked). allow / decline: answer a request. stop: end the recording (or withdraw my permission).
export async function POST(req: Request, ctx: RouteContext<"/api/group-calls/[id]/record">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const r = getRoom(id);
  if (!r || !r.parts.has(me.id)) return fail("You are not in this call.", 403);
  const action = String((await readJson(req))?.action ?? "");
  if (action === "start") {
    if (r.rec && r.rec.by !== me.id) return fail("Someone is already recording this call.", 409);
    r.rec = { by: me.id, ok: new Set([me.id]) };
  } else if (action === "allow") {
    r.rec?.ok.add(me.id);
  } else if (action === "decline") {
    // One "no" is enough: the recording does not start (or stops).
    if (r.rec) r.rec = null;
  } else if (action === "stop") {
    if (r.rec && (r.rec.by === me.id || r.rec.ok.has(me.id))) r.rec = null;
  } else return fail("Unknown action.");
  return json({ ok: true });
}
