import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { isBlocked } from "@/server/conv";
import { moderate } from "@/server/moderation";
import { notifyMembers } from "@/server/notify";
import { CAN_SEE } from "@/server/status";

// Reply privately to someone's status: it arrives as a normal message in your chat with them.
export async function POST(req: Request, ctx: RouteContext<"/api/updates/[id]/reply">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`statusreply:${me.id}`, 60)) return fail("Too many replies. Wait a few minutes.", 429);
  const id = Number((await ctx.params).id);
  const text = String((await readJson(req))?.text ?? "").trim().slice(0, 1000);
  if (!text) return fail("Write a reply.");
  const s = (await pool.query(`SELECT s.id, s.user_id, s.body FROM statuses s WHERE s.id = $2 AND s.created_at > now() - interval '24 hours' AND ${CAN_SEE}`, [me.id, id])).rows[0];
  if (!s) return fail("Status not found.", 404);
  if (s.user_id === me.id) return fail("You can't reply to your own status.");
  if (await isBlocked(me.id, s.user_id)) return fail("You can't message this person.", 403);

  const [a, b] = me.id < s.user_id ? [me.id, s.user_id] : [s.user_id, me.id];
  let conv = (await pool.query("SELECT id, encrypted FROM conversations WHERE user_a = $1 AND user_b = $2", [a, b])).rows[0];
  if (!conv) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const ins = await client.query("INSERT INTO conversations (user_a, user_b) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id, encrypted", [a, b]);
      if (ins.rows[0]) await client.query("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2), ($1, $3)", [ins.rows[0].id, a, b]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    conv = (await pool.query("SELECT id, encrypted FROM conversations WHERE user_a = $1 AND user_b = $2", [a, b])).rows[0];
  }
  if (conv.encrypted) return fail("That chat is end-to-end encrypted. Open the chat to reply.", 409);

  const quote = String(s.body || "📷 Photo").slice(0, 60);
  const body = `↩️ Replying to status “${quote}”\n${text}`;
  const m = (await pool.query("INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3) RETURNING id", [conv.id, me.id, body])).rows[0];
  void moderate(me.id, "message", text, { conversationId: conv.id, ref: String(m.id) });
  void notifyMembers(conv.id, me, null, text);
  return json({ conversationId: conv.id }, 201);
}
