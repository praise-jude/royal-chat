import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { isOnline } from "@/server/typing";
import { sessionUnlocked } from "@/server/chatlock";

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT c.id, c.kind, c.title, c.disappear_secs, c.encrypted, me.pinned_at, me.muted, me.archived, me.locked, me.draft, o.id AS other_id, o.username, o.display_name, o.last_seen, o.about, o.avatar_v, o.show_last_seen, o.verified,
            (SELECT count(*) FROM conversation_members WHERE conversation_id = c.id)::int AS member_count,
            lm.body AS last_body, lm.created_at AS last_at, lm.sender_id AS last_sender, lm.deleted_at AS last_deleted,
            lm.mime AS last_mime, lm.enc AS last_enc, lm.sender_name AS last_sender_name,
            (SELECT count(*) FROM messages m
              WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.id > me.last_read_id AND m.deleted_at IS NULL AND (m.expires_at IS NULL OR m.expires_at > now()))::int AS unread
     FROM conversation_members me
     JOIN conversations c ON c.id = me.conversation_id
     LEFT JOIN LATERAL (
       SELECT u.id, u.username, u.display_name, u.last_seen, u.about, u.avatar_v, u.show_last_seen, u.verified FROM conversation_members x JOIN users u ON u.id = x.user_id
       WHERE c.kind = 'direct' AND x.conversation_id = c.id AND x.user_id <> $1 LIMIT 1
     ) o ON true
     LEFT JOIN LATERAL (
       SELECT m.body, m.created_at, m.sender_id, m.deleted_at, m.enc, a.mime, s.display_name AS sender_name
       FROM messages m LEFT JOIN attachments a ON a.id = m.attachment_id JOIN users s ON s.id = m.sender_id
       WHERE m.conversation_id = c.id AND (m.expires_at IS NULL OR m.expires_at > now()) ORDER BY m.id DESC LIMIT 1
     ) lm ON true
     WHERE me.user_id = $1
     ORDER BY me.pinned_at DESC NULLS LAST, COALESCE(lm.created_at, c.created_at) DESC`,
    [me.id],
  );
  const unlocked = await sessionUnlocked(req);
  // Having the chat list open means new messages have reached this device: mark them delivered.
  void pool.query("UPDATE messages m SET delivered_at = now() FROM conversation_members cm WHERE cm.user_id = $1 AND cm.conversation_id = m.conversation_id AND m.delivered_at IS NULL AND m.sender_id <> $1", [me.id]).catch(() => {});
  const label = (body: string, mime: string | null) =>
    body || (!mime ? "" : mime.startsWith("image/") ? "📷 Photo" : mime.startsWith("audio/") ? "🎤 Voice message" : mime.startsWith("video/") ? "🎬 Video" : "📎 File");
  return json({
    conversations: rows.map((r) => {
      const group = r.kind === "group";
      return {
        id: r.id,
        kind: r.kind,
        memberCount: r.member_count,
        other: group
          ? { id: r.id, username: "", displayName: r.title ?? "Group" }
          : { id: r.other_id, username: r.username, displayName: r.display_name, about: r.about, avatarV: r.avatar_v, verified: !!r.verified },
        pinned: !!r.pinned_at,
        muted: r.muted,
        archived: r.archived,
        locked: !!r.locked,
        draft: r.encrypted || (r.locked && !unlocked) ? "" : (r.draft ?? ""),
        lockedNow: !!r.locked && !unlocked,
        disappearSecs: r.disappear_secs,
        encrypted: r.encrypted,
        online: group || !r.show_last_seen ? false : isOnline(r.last_seen),
        lastSeen: group || !r.show_last_seen ? null : r.last_seen,
        last: r.last_at
          ? {
              body: r.locked && !unlocked ? "🔒 Locked chat" : r.last_deleted ? "Message deleted" : r.last_enc ? "🔒 Encrypted message" : label(r.last_body, r.last_mime),
              at: r.last_at,
              mine: r.last_sender === me.id,
              sender: group && r.last_sender !== me.id ? String(r.last_sender_name).split(" ")[0] : null,
            }
          : null,
        unread: r.unread,
      };
    }),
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
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ins = await client.query("INSERT INTO conversations (user_a, user_b) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id", [a, b]);
    if (ins.rows[0]) {
      await client.query("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2), ($1, $3)", [ins.rows[0].id, a, b]);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  const { rows } = await pool.query("SELECT id FROM conversations WHERE user_a = $1 AND user_b = $2", [a, b]);
  return json({ id: rows[0].id });
}
