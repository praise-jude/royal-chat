import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID, directConversation, isBlocked } from "@/server/conv";
import { moderate } from "@/server/moderation";
import { notifyMembers } from "@/server/notify";

// Send one message to everyone on a list. Each person gets it in their own private chat with me, and replies come back there.
export async function POST(req: Request, ctx: RouteContext<"/api/broadcasts/[id]/send">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`broadcast:${me.id}`, 12)) return fail("You're sending too many broadcasts. Try again in a few minutes.", 429);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("List not found.", 404);
  const text = String((await readJson(req))?.body ?? "").trim();
  if (!text || text.length > 4000) return fail("Write a message (up to 4000 characters).");
  const list = (await pool.query("SELECT id FROM broadcast_lists WHERE id = $1 AND owner_id = $2", [id, me.id])).rows[0];
  if (!list) return fail("List not found.", 404);
  const members = (await pool.query("SELECT m.user_id FROM broadcast_members m JOIN users u ON u.id = m.user_id WHERE m.list_id = $1 AND NOT u.suspended", [id])).rows.map((r) => r.user_id as string);

  let sent = 0;
  let skipped = 0;
  for (const uid of members) {
    try {
      if (await isBlocked(me.id, uid)) { skipped++; continue; }
      const conv = await directConversation(me.id, uid);
      if (conv.encrypted) { skipped++; continue; } // can't write plain text into an encrypted chat
      const disappear = (await pool.query("SELECT disappear_secs FROM conversations WHERE id = $1", [conv.id])).rows[0]?.disappear_secs ?? null;
      const m = (await pool.query("INSERT INTO messages (conversation_id, sender_id, body, expires_at) VALUES ($1, $2, $3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + make_interval(secs => $4::int) END) RETURNING id", [conv.id, me.id, text, disappear])).rows[0];
      void notifyMembers(conv.id, me, null, text);
      if (sent === 0) void moderate(me.id, "message", text, { conversationId: conv.id, ref: String(m.id) });
      sent++;
    } catch {
      skipped++;
    }
  }
  return json({ sent, skipped });
}
