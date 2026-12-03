import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";

async function target(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages/[mid]/star">) {
  const me = await getUser(req);
  if (!me) return { err: fail("Not signed in.", 401) };
  const { id, mid } = await ctx.params;
  const messageId = Number(mid);
  if (!(await membership(id, me.id)) || !Number.isSafeInteger(messageId)) return { err: fail("Message not found.", 404) };
  const ok = await pool.query("SELECT 1 FROM messages WHERE id = $1 AND conversation_id = $2 AND deleted_at IS NULL", [messageId, id]);
  if (!ok.rowCount) return { err: fail("Message not found.", 404) };
  return { me, messageId };
}

// Star a message (private to me).
export async function PUT(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages/[mid]/star">) {
  const t = await target(req, ctx);
  if (t.err) return t.err;
  await pool.query("INSERT INTO message_stars (user_id, message_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [t.me!.id, t.messageId]);
  return json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages/[mid]/star">) {
  const t = await target(req, ctx);
  if (t.err) return t.err;
  await pool.query("DELETE FROM message_stars WHERE user_id = $1 AND message_id = $2", [t.me!.id, t.messageId]);
  return json({ ok: true });
}
