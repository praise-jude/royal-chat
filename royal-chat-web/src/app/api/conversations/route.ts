import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { isOnline } from "@/server/typing";

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT c.id, o.id AS other_id, o.username, o.display_name, o.last_seen,
            lm.body AS last_body, lm.created_at AS last_at, lm.sender_id AS last_sender, lm.deleted_at AS last_deleted,
            (SELECT count(*) FROM messages m
              WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL AND m.deleted_at IS NULL)::int AS unread
     FROM conversations c
     JOIN users o ON o.id = CASE WHEN c.user_a = $1 THEN c.user_b ELSE c.user_a END
     LEFT JOIN LATERAL (
       SELECT body, created_at, sender_id, deleted_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1
     ) lm ON true
     WHERE c.user_a = $1 OR c.user_b = $1
     ORDER BY COALESCE(lm.created_at, c.created_at) DESC`,
    [me.id],
  );
  return json({
    conversations: rows.map((r) => ({
      id: r.id,
      other: { id: r.other_id, username: r.username, displayName: r.display_name },
      online: isOnline(r.last_seen),
      lastSeen: r.last_seen,
      last: r.last_at ? { body: r.last_deleted ? "Message deleted" : r.last_body, at: r.last_at, mine: r.last_sender === me.id } : null,
      unread: r.unread,
    })),
  });
}

// Start (or reopen) a one-to-one chat with someone, by username.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const body = await readJson(req);
  const username = String(body?.username ?? "").trim().toLowerCase();
  const other = (await pool.query("SELECT id FROM users WHERE username = $1", [username])).rows[0];
  if (!other) return fail("No such user.", 404);
  if (other.id === me.id) return fail("You can't chat with yourself.");

  const [a, b] = me.id < other.id ? [me.id, other.id] : [other.id, me.id];
  await pool.query("INSERT INTO conversations (user_a, user_b) VALUES ($1, $2) ON CONFLICT DO NOTHING", [a, b]);
  const { rows } = await pool.query("SELECT id FROM conversations WHERE user_a = $1 AND user_b = $2", [a, b]);
  return json({ id: rows[0].id });
}
