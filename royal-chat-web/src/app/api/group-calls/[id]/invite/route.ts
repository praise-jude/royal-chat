import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { callable } from "@/server/conference";
import { getRoom, invite } from "@/server/groupcalls";
import { notifyUsers } from "@/server/notify";

// Add people to a call that is already going on (only someone in the call can do this). Their devices ring.
export async function POST(req: Request, ctx: RouteContext<"/api/group-calls/[id]/invite">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`ginvite:${me.id}`, 60)) return fail("Too many invitations. Try again later.", 429);
  const { id } = await ctx.params;
  const r = getRoom(id);
  if (!r || !r.parts.has(me.id)) return fail("You are not in this call.", 403);
  const b = await readJson(req);
  const picked = await callable(me.id, Array.isArray(b?.userIds) ? b.userIds.map(String) : [], r.video);
  if (!picked.length) return fail("Those people can't be called right now.", 403);
  invite(r, picked.map((p) => p.id));
  r.open = true; // people added from outside the group chat must be able to join
  r.by = me.displayName;
  void notifyUsers(picked.map((p) => p.id), r.title, `${me.displayName} is adding you to a call. Tap to join.`, id, true).catch(() => {});
  return json({ ok: true, invited: picked.length });
}
