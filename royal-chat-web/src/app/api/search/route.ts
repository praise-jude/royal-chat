import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { sessionUnlocked } from "@/server/chatlock";

// Search across all my chats: message text and file names (documents, photos, videos, audio).
// Encrypted chats, locked chats (until unlocked) and view-once pictures are never searched.
// type: all | photos | videos | audio | docs
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const type = url.searchParams.get("type") ?? "all";
  if (!q && type === "all") return json({ results: [] });
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const unlocked = await sessionUnlocked(req);
  const typeSql =
    type === "photos" ? "a.mime LIKE 'image/%'" : type === "videos" ? "a.mime LIKE 'video/%'" : type === "audio" ? "a.mime LIKE 'audio/%'" : type === "docs" ? "a.id IS NOT NULL AND a.mime NOT LIKE 'image/%' AND a.mime NOT LIKE 'video/%' AND a.mime NOT LIKE 'audio/%'" : "true";
  const { rows } = await pool.query(
    `SELECT m.id, m.conversation_id, m.body, m.created_at, m.sender_id, c.kind, c.title, o.display_name AS other_name,
            a.id AS att_id, a.name AS att_name, a.mime AS att_mime, a.size AS att_size
     FROM messages m
     JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = $1
     JOIN conversations c ON c.id = m.conversation_id
     LEFT JOIN attachments a ON a.id = m.attachment_id
     LEFT JOIN LATERAL (SELECT u.display_name FROM conversation_members x JOIN users u ON u.id = x.user_id WHERE c.kind = 'direct' AND x.conversation_id = c.id AND x.user_id <> $1 LIMIT 1) o ON true
     WHERE m.deleted_at IS NULL AND NOT m.enc AND NOT m.view_once AND (m.expires_at IS NULL OR m.expires_at > now())
       AND ($3 OR NOT cm.locked) AND ${typeSql}
       AND ($2 = '%%' OR m.body ILIKE $2 OR a.name ILIKE $2)
     ORDER BY m.id DESC LIMIT 60`,
    [me.id, like, unlocked],
  );
  return json({
    results: rows.map((r) => ({
      id: Number(r.id),
      conversationId: r.conversation_id,
      chat: r.kind === "group" ? (r.title ?? "Group") : (r.other_name ?? "Chat"),
      mine: r.sender_id === me.id,
      body: String(r.body ?? "").slice(0, 160),
      at: r.created_at,
      attachment: r.att_id ? { id: r.att_id, name: r.att_name, mime: r.att_mime, size: Number(r.att_size) } : null,
    })),
  });
}
