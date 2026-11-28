import { fail, getUser, json } from "@/server/auth";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { pool } from "@/server/db";
import { publish } from "@/server/events";
import { memberIds } from "@/server/conv";


const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");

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
  // Remove the attached file too.
  const att = await pool.query("DELETE FROM attachments WHERE id = (SELECT attachment_id FROM messages WHERE id = $1) RETURNING id", [messageId]);
  if (att.rows[0]) await unlink(path.join(UPLOAD_DIR, att.rows[0].id)).catch(() => {});
  publish(await memberIds(id), { type: "chat", conversationId: id });
  return json({ ok: true });
}
