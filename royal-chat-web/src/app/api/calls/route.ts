import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { createCall, currentCall, getCall, iceServers } from "@/server/calls";
import { isBlocked, membership, otherMembers } from "@/server/conv";
import { notifyUsers } from "@/server/notify";

const view = (c: NonNullable<ReturnType<typeof currentCall>>, me: string) => ({
  id: c.id,
  conversationId: c.convId,
  video: c.video,
  state: c.state,
  reason: c.reason ?? null,
  incoming: c.callee.id === me,
  peerName: c.callee.id === me ? c.caller.name : c.callee.name,
  answeredAt: c.answeredAt ?? null,
});

// Poll: the live call I'm part of (ringing, active, or just ended), plus ICE servers for the browser.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const c = currentCall(me.id);
  return json({ call: c ? view(c, me.id) : null, iceServers: c ? await iceServers() : undefined });
}

// Start a call in a one-to-one chat. Body: { conversationId, video }
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`call:${me.id}`, 30)) return fail("Too many calls. Try again later.", 429);
  const body = await readJson(req);
  const convId = String(body?.conversationId ?? "");
  const mem = await membership(convId, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  if (mem.kind !== "direct") return fail("Calls are available in one-to-one chats.");
  const other = (await otherMembers(convId, me.id))[0];
  if (!other) return fail("Conversation not found.", 404);
  if (await isBlocked(me.id, other.id)) return fail("You can't call this person.", 403);
  const call = createCall({
    convId,
    caller: { id: me.id, name: me.displayName },
    callee: { id: other.id, name: other.display_name },
    video: body?.video === true,
  });
  if (!call) return fail("One of you is already on a call.", 409);
  const ringText = body?.video === true ? "📹 Incoming video call" : "📞 Incoming voice call";
  void notifyUsers([other.id], me.displayName, ringText, convId, true);
  // A sleeping phone only dings once per push, so keep ringing: send the alert again every 4 seconds until the call is answered, declined or missed.
  let rings = 0;
  const again = setInterval(() => {
    if (++rings > 8 || getCall(call.id, other.id)?.state !== "ringing") return clearInterval(again);
    void notifyUsers([other.id], me.displayName, ringText, convId, true);
  }, 4000);
  return json({ id: call.id, iceServers: await iceServers() }, 201);
}
