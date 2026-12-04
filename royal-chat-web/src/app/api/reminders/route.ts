import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";

// My pending reminders, with a short preview (never of encrypted messages).
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT r.id, r.conversation_id, r.message_id, r.remind_at, CASE WHEN m.enc THEN '🔒 Encrypted message' ELSE left(m.body, 80) END AS preview
     FROM message_reminders r JOIN messages m ON m.id = r.message_id
     WHERE r.user_id = $1 AND r.status = 'pending' ORDER BY r.remind_at`,
    [me.id],
  );
  return json({ reminders: rows.map((r) => ({ id: Number(r.id), conversationId: r.conversation_id, messageId: Number(r.message_id), at: r.remind_at, preview: r.preview })) });
}

// Remind me about a message: { conversationId, messageId, remindAt }.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  const conv = String(b?.conversationId ?? "");
  const mid = Number(b?.messageId);
  const at = new Date(String(b?.remindAt ?? ""));
  if (!Number.isSafeInteger(mid) || Number.isNaN(at.getTime())) return fail("Pick a message and a time.");
  if (at.getTime() < Date.now() + 30_000) return fail("Pick a time in the future.");
  if (at.getTime() > Date.now() + 366 * 86_400_000) return fail("Reminders can be up to a year ahead.");
  if (!(await membership(conv, me.id))) return fail("Conversation not found.", 404);
  if (!(await pool.query("SELECT 1 FROM messages WHERE id = $1 AND conversation_id = $2 AND deleted_at IS NULL", [mid, conv])).rowCount) return fail("Message not found.", 404);
  if ((await pool.query("SELECT count(*)::int AS n FROM message_reminders WHERE user_id = $1 AND status = 'pending'", [me.id])).rows[0].n >= 100) return fail("You have too many pending reminders.", 409);
  const r = await pool.query("INSERT INTO message_reminders (user_id, conversation_id, message_id, remind_at) VALUES ($1, $2, $3, $4) RETURNING id", [me.id, conv, mid, at.toISOString()]);
  return json({ id: Number(r.rows[0].id) }, 201);
}
