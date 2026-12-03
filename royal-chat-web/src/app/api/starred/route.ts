import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// All my starred messages across chats.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT m.id, m.conversation_id, m.body, m.created_at, m.sender_id, u.display_name AS sender, c.kind, c.title,
            (SELECT o.display_name FROM conversation_members x JOIN users o ON o.id = x.user_id WHERE x.conversation_id = c.id AND x.user_id <> $1 LIMIT 1) AS other_name,
            a.mime, m.enc
     FROM message_stars s JOIN messages m ON m.id = s.message_id AND m.deleted_at IS NULL
     JOIN conversation_members me ON me.conversation_id = m.conversation_id AND me.user_id = $1
     JOIN conversations c ON c.id = m.conversation_id JOIN users u ON u.id = m.sender_id
     LEFT JOIN attachments a ON a.id = m.attachment_id
     WHERE s.user_id = $1 ORDER BY s.created_at DESC LIMIT 100`,
    [me.id],
  );
  return json({
    starred: rows.map((r) => ({
      id: Number(r.id),
      conversationId: r.conversation_id,
      chat: r.kind === "group" ? (r.title ?? "Group") : r.other_name,
      sender: r.sender_id === me.id ? "You" : r.sender,
      body: r.enc ? "🔒 Encrypted message" : r.body || (r.mime ? "📎 Attachment" : ""),
      at: r.created_at,
    })),
  });
}
