import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";
import { premiumOf } from "@/server/settings";

// My scheduled messages (pending first).
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT s.id, s.body, s.send_at, s.status, s.error, s.conversation_id, c.kind, c.title,
            (SELECT o.display_name FROM conversation_members x JOIN users o ON o.id = x.user_id WHERE x.conversation_id = c.id AND x.user_id <> $1 LIMIT 1) AS other_name
     FROM scheduled_messages s JOIN conversations c ON c.id = s.conversation_id
     WHERE s.user_id = $1 AND s.status <> 'cancelled' ORDER BY (s.status = 'pending') DESC, s.send_at DESC LIMIT 60`,
    [me.id],
  );
  return json({ scheduled: rows.map((r) => ({ id: Number(r.id), body: /^e2e1:/.test(r.body) ? "🔒 Encrypted message" : r.body, encrypted: /^e2e1:/.test(r.body), at: r.send_at, status: r.status, error: r.error, conversationId: r.conversation_id, chat: r.kind === "group" ? (r.title ?? "Group") : r.other_name })) });
}

// Schedule a message. For encrypted chats the app encrypts it first, so the server never sees the text.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  const convId = String(b?.conversationId ?? "");
  const body = String(b?.body ?? "").trim();
  const when = new Date(String(b?.sendAt ?? ""));
  if (!(await membership(convId, me.id))) return fail("Conversation not found.", 404);
  if (!body || body.length > 4000) return fail("Write a message (up to 4000 characters).");
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 20_000) return fail("Pick a time in the future.");
  if (when.getTime() > Date.now() + 366 * 86_400_000) return fail("You can schedule up to a year ahead.");
  const pending = (await pool.query("SELECT count(*)::int AS n FROM scheduled_messages WHERE user_id = $1 AND status = 'pending'", [me.id])).rows[0].n;
  const limit = (await premiumOf(me.id)) ? 100 : 5;
  if (pending >= limit) return fail(limit === 5 ? "You can have 5 scheduled messages at once. Royal Premium raises this to 100." : "You have too many scheduled messages.", 402);
  const reply = b?.replyTo != null && Number.isSafeInteger(Number(b.replyTo)) ? Number(b.replyTo) : null;
  const r = await pool.query("INSERT INTO scheduled_messages (user_id, conversation_id, body, reply_to, send_at) VALUES ($1, $2, $3, $4, $5) RETURNING id", [me.id, convId, body, reply, when.toISOString()]);
  return json({ id: Number(r.rows[0].id) }, 201);
}
