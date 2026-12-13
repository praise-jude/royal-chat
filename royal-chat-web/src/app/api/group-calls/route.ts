import { randomUUID } from "node:crypto";
import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { iceServers } from "@/server/calls";
import { memberIds, membership } from "@/server/conv";
import { callable } from "@/server/conference";
import { MAX_PEOPLE, getRoom, joinRoom, publicParts } from "@/server/groupcalls";
import { notifyUsers } from "@/server/notify";

// Is there a call going on right now? (?conversationId= for a group chat, or the id of a conference)
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const cid = new URL(req.url).searchParams.get("conversationId") ?? "";
  const r = getRoom(cid);
  const allowed = r?.open || !!(await membership(cid, me.id));
  if (!allowed) return json({ active: false });
  return json({ active: !!r, count: r?.parts.size ?? 0, video: r?.video ?? true, title: r?.title ?? "", max: MAX_PEOPLE });
}

// Start or join a call. Three ways:
//   { userIds: [...] }          start a conference with these people (their phones and browsers ring)
//   { conversationId: <room> }  join a conference you were invited to, or whose link you have
//   { conversationId: <group> } start or join the call of a group chat (members only; starting it rings the others)
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`gcall:${me.id}`, 60)) return fail("Too many calls. Try again later.", 429);
  const b = await readJson(req);
  let video = b?.video !== false;
  const user = { id: me.id, name: me.displayName };
  let id = String(b?.conversationId ?? "");
  let res: ReturnType<typeof joinRoom>;
  let ring: string[] = [];
  let title = "";

  if (Array.isArray(b?.userIds)) {
    const picked = await callable(me.id, b.userIds.map(String), video);
    if (!picked.length) return fail("None of those people can be called right now (they may have calls turned off).", 403);
    id = randomUUID();
    title = [me.displayName, ...picked.map((p) => p.name)].map((n) => n.split(" ")[0]).join(", ").slice(0, 60);
    ring = picked.map((p) => p.id);
    res = joinRoom(id, user, title, video, { open: true, invite: ring });
  } else {
    const room = getRoom(id);
    if (room?.open) {
      video = room.video;
      title = room.title;
      res = joinRoom(id, user, room.title, room.video);
    } else {
      const mem = await membership(id, me.id);
      if (!mem) return fail("This call has ended, or you are not invited.", 404);
      if (mem.kind !== "group") return fail("Group calls are for group chats. Use the normal call button for one person.");
      title = mem.title ?? "Group";
      const others = (await callable(me.id, (await memberIds(id)).filter((u) => u !== me.id), video)).map((p) => p.id);
      res = joinRoom(id, user, title, video, { invite: others });
      if (typeof res !== "string" && res.started) ring = others;
    }
  }
  if (typeof res === "string") return fail(res, 409);
  if (ring.length) void notifyUsers(ring, title, `${me.displayName} is calling: group ${video ? "video" : "voice"} call. Tap to join.`, id, true).catch(() => {});
  return json({ id, video: res.room.video, title: res.room.title, participants: publicParts(res.room), startedAt: res.room.startedAt, iceServers: await iceServers(res.room.video), max: MAX_PEOPLE }, 201);
}
