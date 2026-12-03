import { copyFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";
import { notifyMembers } from "@/server/notify";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");

// Forward one message (text and/or its file) to up to 5 other chats I belong to.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  const messageId = Number(b?.messageId);
  const targets = Array.isArray(b?.conversationIds) ? [...new Set((b!.conversationIds as unknown[]).map(String))].slice(0, 5) : [];
  if (!Number.isSafeInteger(messageId) || targets.length === 0) return fail("Pick a message and at least one chat.");
  const src = (await pool.query("SELECT conversation_id, body, attachment_id, enc FROM messages WHERE id = $1 AND deleted_at IS NULL", [messageId])).rows[0];
  if (!src || !(await membership(src.conversation_id, me.id))) return fail("Message not found.", 404);

  if (src.enc) return fail("Encrypted messages are forwarded from the app after decrypting.");
  let sent = 0;

  for (const cid of targets) {
    const mem = await membership(cid, me.id);
    if (!mem || mem.encrypted) continue;
    let attId: string | null = null;
    if (src.attachment_id) {
      const a = (
        await pool.query(
          `INSERT INTO attachments (conversation_id, uploader_id, name, mime, size, duration_ms)
           SELECT $2, $3, name, mime, size, duration_ms FROM attachments WHERE id = $1 RETURNING id`,
          [src.attachment_id, cid, me.id],
        )
      ).rows[0];
      if (a) {
        try {
          await copyFile(path.join(UPLOAD_DIR, src.attachment_id), path.join(UPLOAD_DIR, a.id));
          attId = a.id;
        } catch {
          await pool.query("DELETE FROM attachments WHERE id = $1", [a.id]);
        }
      }
    }
    if (!src.body && !attId) continue;
    await pool.query(
      "INSERT INTO messages (conversation_id, sender_id, body, attachment_id, forwarded, expires_at) VALUES ($1, $2, $3, $4, true, CASE WHEN $5::int IS NULL THEN NULL ELSE now() + make_interval(secs => $5::int) END)",
      [cid, me.id, src.body, attId, mem.disappearSecs],
    );
    void notifyMembers(cid, me, mem.kind === "group" ? (mem.title ?? "Group") : null, src.body || "↪ Forwarded");
    sent += 1;
  }
  return json({ sent });
}
