import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";

// Pins one message at the top of the chat (any member in a chat; group admins only in groups).
export async function PUT(req: Request, ctx: RouteContext<"/api/conversations/[id]/pin">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  if (mem.kind === "group" && mem.role !== "admin") return fail("Only group admins can pin messages.", 403);
  const b = await readJson(req);
  const mid = Number(b?.messageId);
  if (!Number.isSafeInteger(mid)) return fail("Pick a message.");
  const ok = (await pool.query("SELECT 1 FROM messages WHERE id = $1 AND conversation_id = $2 AND deleted_at IS NULL AND NOT enc", [mid, id])).rowCount;
  if (!ok) return fail("That message can't be pinned (encrypted or deleted).", 400);
  await pool.query("UPDATE conversations SET pinned_message_id = $2 WHERE id = $1", [id, mid]);
  return json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/conversations/[id]/pin">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  if (mem.kind === "group" && mem.role !== "admin") return fail("Only group admins can unpin.", 403);
  await pool.query("UPDATE conversations SET pinned_message_id = NULL WHERE id = $1", [id]);
  return json({ ok: true });
}
