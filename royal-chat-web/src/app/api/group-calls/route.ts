import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { iceServers } from "@/server/calls";
import { isBlocked, memberIds, membership } from "@/server/conv";
import { MAX_PEOPLE, getRoom, joinRoom, publicParts } from "@/server/groupcalls";
import { notifyUsers } from "@/server/notify";

// Is there a call going on in this group right now? (?conversationId=)
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const cid = new URL(req.url).searchParams.get("conversationId") ?? "";
  if (!(await membership(cid, me.id))) return json({ active: false });
  const r = getRoom(cid);
  return json({ active: !!r, count: r?.parts.size ?? 0, video: r?.video ?? true, max: MAX_PEOPLE });
}

// Start or join the group call. Only members of the group can join.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`gcall:${me.id}`, 40)) return fail("Too many calls. Try again later.", 429);
  const b = await readJson(req);
  const cid = String(b?.conversationId ?? "");
  const mem = await membership(cid, me.id);
  if (!mem) return fail("Group not found.", 404);
  if (mem.kind !== "group") return fail("Group calls are for group chats. Use the normal call button for one person.");
  const video = b?.video !== false;
  const res = joinRoom(cid, { id: me.id, name: me.displayName }, mem.title ?? "Group", video);
  if (typeof res === "string") return fail(res, 409);
  if (res.started) {
    const others = (await memberIds(cid)).filter((u) => u !== me.id);
    // Don't ring people who blocked me (or whom I blocked).
    const ok: string[] = [];
    for (const u of others) if (!(await isBlocked(me.id, u))) ok.push(u);
    if (ok.length) void notifyUsers(ok, `${mem.title ?? "Group"}`, `${me.displayName} started a group ${video ? "video" : "voice"} call. Tap to join.`, cid, false).catch(() => {});
  }
  return json({ id: cid, video: res.room.video, participants: publicParts(res.room), startedAt: res.room.startedAt, iceServers: await iceServers(), max: MAX_PEOPLE }, 201);
}
