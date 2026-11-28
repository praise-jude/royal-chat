import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { publish } from "@/server/events";
import { memberIds } from "@/server/conv";


const ALLOWED = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

// Set (or clear, with emoji: null) my one reaction on a message in a conversation I belong to.
export async function PUT(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages/[mid]/reaction">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id, mid } = await ctx.params;
  const messageId = Number(mid);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isSafeInteger(messageId)) return fail("Message not found.", 404);

  const visible = await pool.query(
    `SELECT 1 FROM messages m JOIN conversation_members c ON c.conversation_id = m.conversation_id
     WHERE m.id = $1 AND c.conversation_id = $2 AND c.user_id = $3 AND m.deleted_at IS NULL`,
    [messageId, id, me.id],
  );
  if (!visible.rowCount) return fail("Message not found.", 404);

  const body = await readJson(req);
  const emoji = body?.emoji == null ? null : String(body.emoji);
  if (emoji === null) {
    await pool.query("DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2", [messageId, me.id]);
  } else {
    if (!ALLOWED.includes(emoji)) return fail("That reaction isn't supported.");
    await pool.query(
      `INSERT INTO message_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3)
       ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = $3, created_at = now()`,
      [messageId, me.id, emoji],
    );
  }
  publish(await memberIds(id), { type: "chat", conversationId: id });
  return json({ ok: true });
}
