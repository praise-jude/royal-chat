import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { iceServers } from "@/server/calls";
import { moderate } from "@/server/moderation";
import { MAX_VIEWERS, addChat, endLive, getLive } from "@/server/lives";

// Room state, polled about once a second: new chat lines, viewer count, and whether it ended. Polling also counts as "I'm still here".
export async function GET(req: Request, ctx: RouteContext<"/api/lives/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const l = getLive(id);
  if (!l) return json({ ended: true });
  const host = l.host.id === me.id;
  const now = Date.now();
  if (host) l.hostSeen = now;
  else {
    const v = l.viewers.get(me.id);
    if (v) v.seen = now;
  }
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  return json({
    ended: false,
    title: l.title,
    host: l.host,
    role: host ? "host" : "viewer",
    viewers: l.viewers.size,
    coins: l.coins,
    likes: l.likes,
    top: [...l.gifters.entries()].sort((a, b) => b[1].coins - a[1].coins).slice(0, 5).map(([id, g]) => ({ id, name: g.name, coins: g.coins })),
    startedAt: l.startedAt,
    chat: l.chat.filter((c) => c.n > after),
    iceServers: after === 0 ? await iceServers() : undefined,
  });
}

// Actions: join, leave, end (host), chat.
export async function POST(req: Request, ctx: RouteContext<"/api/lives/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const l = getLive(id);
  if (!l) return fail("This live has ended.", 404);
  const b = await readJson(req);
  const action = String(b?.action ?? "");
  const host = l.host.id === me.id;
  if (action === "join") {
    if (host) return json({ ok: true });
    if (!l.viewers.has(me.id) && l.viewers.size >= MAX_VIEWERS) return fail(`This live is full (${MAX_VIEWERS} viewers). Try again in a moment.`, 409);
    if (!l.viewers.has(me.id)) addChat(l, { kind: "join", user: me.id, name: me.displayName, text: "joined" });
    l.viewers.set(me.id, { name: me.displayName, seen: Date.now() });
    return json({ ok: true });
  }
  if (action === "leave") {
    l.viewers.delete(me.id);
    return json({ ok: true });
  }
  if (action === "end") {
    if (!host) return fail("Only the host can end the live.", 403);
    endLive(id);
    return json({ ok: true });
  }
  if (action === "like") {
    // Tap-to-like: up to 10 taps per request, and at most about 12 taps a second per person.
    const n = Math.max(1, Math.min(10, Math.floor(Number(b?.n ?? 1)) || 1));
    const last = l.likeSeen.get(me.id) ?? 0;
    const allowed = Math.min(n, Math.floor((Date.now() - last) / 80) || 0);
    if (allowed > 0) {
      l.likes += allowed;
      l.likeSeen.set(me.id, Date.now());
    }
    return json({ likes: l.likes });
  }
  if (action === "chat") {
    if (!host && !l.viewers.has(me.id)) return fail("Join the live to chat.", 403);
    if (tooMany(`livechat:${me.id}`, 200)) return fail("Slow down a little.", 429);
    const text = String(b?.text ?? "").trim().slice(0, 300);
    if (!text) return fail("Type a message.");
    addChat(l, { kind: "chat", user: me.id, name: me.displayName, text });
    void moderate(me.id, "live", text, { ref: `${id}:${l.n}` });
    return json({ ok: true });
  }
  return fail("Unknown action.");
}
