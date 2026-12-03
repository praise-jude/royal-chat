import { fail, getUser, json, readJson } from "@/server/auth";
import { addSignal, getLive } from "@/server/lives";

// WebRTC hand-shake messages between the host and each viewer.
export async function GET(req: Request, ctx: RouteContext<"/api/lives/[id]/signal">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const l = getLive(id);
  if (!l) return json({ signals: [] });
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  return json({ signals: l.signals.filter((s) => s.n > after && s.to === me.id).map((s) => ({ n: s.n, from: s.from, data: s.data })) });
}

// Body: { to?: viewerId (host only), data }. Viewers always send to the host.
export async function POST(req: Request, ctx: RouteContext<"/api/lives/[id]/signal">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const l = getLive(id);
  if (!l) return fail("This live has ended.", 404);
  const b = await readJson(req);
  const host = l.host.id === me.id;
  const to = host ? String(b?.to ?? "") : l.host.id;
  if (!host && !l.viewers.has(me.id)) return fail("Join the live first.", 403);
  if (host && !l.viewers.has(to)) return json({ ok: true });
  if (JSON.stringify(b?.data ?? "").length > 20000) return fail("Too large.", 413);
  addSignal(l, me.id, to, b?.data);
  return json({ ok: true });
}
