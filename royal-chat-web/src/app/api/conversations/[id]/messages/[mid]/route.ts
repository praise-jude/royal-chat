import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Delete for everyone: only the sender, and the text is wiped on the server (a "message deleted" placeholder remains).
export async function DELETE(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages/[mid]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id, mid } = await ctx.params;
  const messageId = Number(mid);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isSafeInteger(messageId)) return fail("Message not found.", 404);
  const r = await pool.query(
    "UPDATE messages SET deleted_at = now(), body = '' WHERE id = $1 AND conversation_id = $2 AND sender_id = $3 AND deleted_at IS NULL",
    [messageId, id, me.id],
  );
  if (!r.rowCount) return fail("You can only delete your own messages.", 403);
  await pool.query("DELETE FROM message_reactions WHERE message_id = $1", [messageId]);
  return json({ ok: true });
}
