import { fail, getUser, json } from "@/server/auth";
import { getRoom, leaveRoom, publicParts } from "@/server/groupcalls";

// Polled about once a second: who is in the call, plus hand-shake messages addressed to me. Polling also counts as "I'm still here".
export async function GET(req: Request, ctx: RouteContext<"/api/group-calls/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const r = getRoom(id);
  const mine = r?.parts.get(me.id);
  if (!r || !mine) return json({ active: false });
  mine.seen = Date.now();
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  return json({
    active: true,
    video: r.video,
    startedAt: r.startedAt,
    participants: publicParts(r),
    // Recording needs everyone's permission: who is recording and who has said yes so far.
    rec: r.rec ? { by: r.rec.by, byName: r.parts.get(r.rec.by)?.name ?? "Someone", ok: [...r.rec.ok] } : null,
    signals: r.signals.filter((s) => s.n > after && s.to === me.id).map((s) => ({ n: s.n, from: s.from, data: s.data })),
  });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/group-calls/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  leaveRoom((await ctx.params).id, me.id);
  return json({ ok: true });
}
