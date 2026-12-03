import { fail, getUser, json, readJson } from "@/server/auth";
import { getCall, pushSignal } from "@/server/calls";
import { publish } from "@/server/events";

// Send a WebRTC signaling blob (offer / answer / ICE candidate) to the other person. Body: { data }
export async function POST(req: Request, ctx: RouteContext<"/api/calls/[id]/signal">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const c = getCall(id, me.id);
  if (!c || c.state === "ended") return fail("Call not found.", 404);
  const body = await readJson(req);
  if (body?.data == null || JSON.stringify(body.data).length > 20_000) return fail("Invalid signal.");
  pushSignal(c, c.caller.id === me.id ? c.callee.id : c.caller.id, body.data);
  // The signal itself rides on the push, so the other side doesn't need another round trip to fetch it.
  publish([c.caller.id === me.id ? c.callee.id : c.caller.id], { type: "call", signal: { callId: c.id, n: c.seq, data: body.data } });
  return json({ ok: true });
}

// Fetch signals addressed to me that I haven't seen yet: ?after=<last n>
export async function GET(req: Request, ctx: RouteContext<"/api/calls/[id]/signal">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const c = getCall(id, me.id);
  if (!c) return fail("Call not found.", 404);
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  const signals = c.signals.filter((s) => s.to === me.id && s.n > after);
  return json({ signals: signals.map((s) => ({ n: s.n, data: s.data })), state: c.state });
}
