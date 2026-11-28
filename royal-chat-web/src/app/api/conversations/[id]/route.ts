import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";

// Rename a group (admins only).
export async function PATCH(req: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  if (mem.kind !== "group" || mem.role !== "admin") return fail("Only group admins can rename it.", 403);
  const name = String((await readJson(req))?.name ?? "").trim();
  if (name.length < 1 || name.length > 80) return fail("Give the group a name (up to 80 characters).");
  await pool.query("UPDATE conversations SET title = $2 WHERE id = $1", [id, name]);
  return json({ ok: true });
}
