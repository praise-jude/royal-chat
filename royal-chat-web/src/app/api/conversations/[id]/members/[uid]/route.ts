import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID, membership } from "@/server/conv";

// Remove someone (admins), or leave the group yourself. If the last admin leaves, the longest-standing member becomes admin.
export async function DELETE(req: Request, ctx: RouteContext<"/api/conversations/[id]/members/[uid]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id, uid } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem || !UUID.test(uid)) return fail("Conversation not found.", 404);
  if (mem.kind !== "group") return fail("You can't leave a one-to-one chat.");
  if (uid !== me.id && mem.role !== "admin") return fail("Only admins can remove people.", 403);
  const r = await pool.query("DELETE FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [id, uid]);
  if (!r.rowCount) return fail("Not a member.", 404);

  const left = (await pool.query("SELECT user_id, role FROM conversation_members WHERE conversation_id = $1 ORDER BY joined_at", [id])).rows;
  if (!left.length) await pool.query("DELETE FROM conversations WHERE id = $1", [id]);
  else if (!left.some((m) => m.role === "admin")) {
    await pool.query("UPDATE conversation_members SET role = 'admin' WHERE conversation_id = $1 AND user_id = $2", [id, left[0].user_id]);
  }
  return json({ ok: true });
}

// Admins promote or demote: { role: "admin" | "member" }
export async function PUT(req: Request, ctx: RouteContext<"/api/conversations/[id]/members/[uid]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id, uid } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem || !UUID.test(uid)) return fail("Conversation not found.", 404);
  if (mem.kind !== "group" || mem.role !== "admin") return fail("Only group admins can change roles.", 403);
  const body = await readJson(req);
  const role = body?.role === "admin" ? "admin" : body?.role === "member" ? "member" : null;
  if (!role) return fail("Role must be admin or member.");
  if (uid === me.id && role === "member") {
    const admins = (await pool.query("SELECT count(*)::int AS n FROM conversation_members WHERE conversation_id = $1 AND role = 'admin'", [id])).rows[0].n;
    if (admins < 2) return fail("Make someone else an admin first.");
  }
  const r = await pool.query("UPDATE conversation_members SET role = $3 WHERE conversation_id = $1 AND user_id = $2", [id, uid, role]);
  if (!r.rowCount) return fail("Not a member.", 404);
  return json({ ok: true });
}
