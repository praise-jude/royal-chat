import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { isOnline, isTyping } from "@/server/typing";

const UUID = /^[0-9a-f-]{36}$/i;

async function peerOf(convId: string, userId: string) {
  if (!UUID.test(convId)) return null;
  const { rows } = await pool.query(
    `SELECT u.id, u.last_seen FROM conversations c
     JOIN users u ON u.id = CASE WHEN c.user_a = $2 THEN c.user_b ELSE c.user_a END
     WHERE c.id = $1 AND (c.user_a = $2 OR c.user_b = $2)`,
    [convId, userId],
  );
  return rows[0] ?? null;
}

type Reaction = { emoji: string; user: string };

// Always returns the latest 200 messages (so reactions, deletes and read ticks stay current) plus the other person's presence.
export async function GET(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const peer = await peerOf(id, me.id);
  if (!peer) return fail("Conversation not found.", 404);

  await pool.query(
    "UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL AND deleted_at IS NULL",
    [id, me.id],
  );
  const { rows } = await pool.query(
    `SELECT m.id, m.sender_id, m.body, m.created_at, m.read_at, m.deleted_at, m.reply_to,
            r.body AS reply_body, r.sender_id AS reply_sender, r.deleted_at AS reply_deleted,
            COALESCE((SELECT json_agg(json_build_object('emoji', x.emoji, 'user', x.user_id))
                      FROM message_reactions x WHERE x.message_id = m.id), '[]'::json) AS reactions
     FROM (SELECT * FROM messages WHERE conversation_id = $1 ORDER BY id DESC LIMIT 200) m
     LEFT JOIN messages r ON r.id = m.reply_to
     ORDER BY m.id`,
    [id],
  );
  return json({
    peer: { online: isOnline(peer.last_seen), lastSeen: peer.last_seen, typing: isTyping(id, peer.id) },
    messages: rows.map((r) => {
      const deleted = !!r.deleted_at;
      const counts = new Map<string, { emoji: string; count: number; mine: boolean }>();
      for (const x of r.reactions as Reaction[]) {
        const c = counts.get(x.emoji) ?? { emoji: x.emoji, count: 0, mine: false };
        c.count += 1;
        c.mine = c.mine || x.user === me.id;
        counts.set(x.emoji, c);
      }
      return {
        id: Number(r.id),
        mine: r.sender_id === me.id,
        body: deleted ? "" : r.body,
        deleted,
        at: r.created_at,
        read: !!r.read_at,
        replyTo: r.reply_to
          ? { id: Number(r.reply_to), mine: r.reply_sender === me.id, body: r.reply_deleted ? "" : (r.reply_body ?? "").slice(0, 120), deleted: !!r.reply_deleted }
          : null,
        reactions: deleted ? [] : [...counts.values()],
      };
    }),
  });
}

export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await peerOf(id, me.id))) return fail("Conversation not found.", 404);

  const body = await readJson(req);
  const text = String(body?.body ?? "").trim();
  if (text.length < 1 || text.length > 4000) return fail("Message must be 1-4000 characters.");

  // A reply must point at a message in the same conversation.
  let replyTo: number | null = null;
  if (body?.replyTo != null) {
    const rid = Number(body.replyTo);
    const ok = Number.isSafeInteger(rid) && (await pool.query("SELECT 1 FROM messages WHERE id = $1 AND conversation_id = $2", [rid, id])).rowCount;
    if (!ok) return fail("The message you're replying to no longer exists.", 404);
    replyTo = rid;
  }
  const { rows } = await pool.query(
    "INSERT INTO messages (conversation_id, sender_id, body, reply_to) VALUES ($1, $2, $3, $4) RETURNING id, created_at",
    [id, me.id, text, replyTo],
  );
  return json({ message: { id: Number(rows[0].id), at: rows[0].created_at } }, 201);
}
