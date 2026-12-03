import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { memberIds, membership } from "@/server/conv";
import { publish } from "@/server/events";

// Rename a group (admins only).
export async function PATCH(req: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  const b = await readJson(req);
  if (b && "disappearSecs" in b) {
    // Disappearing messages: anyone in a direct chat, admins in a group. Applies to new messages only.
    if (mem.kind === "group" && mem.role !== "admin") return fail("Only group admins can change this.", 403);
    const v = b.disappearSecs === null ? null : Number(b.disappearSecs);
    if (v !== null && ![3600, 86400, 604800, 7776000].includes(v)) return fail("Choose off, 1 hour, 24 hours, 7 days or 90 days.");
    await pool.query("UPDATE conversations SET disappear_secs = $2 WHERE id = $1", [id, v]);
    publish(await memberIds(id), { type: "chat", conversationId: id });
    return json({ ok: true });
  }
  if (mem.kind !== "group" || mem.role !== "admin") return fail("Only group admins can rename it.", 403);
  const name = String(b?.name ?? "").trim();
  if (name.length < 1 || name.length > 80) return fail("Give the group a name (up to 80 characters).");
  await pool.query("UPDATE conversations SET title = $2 WHERE id = $1", [id, name]);
  return json({ ok: true });
}
