import { unlink } from "node:fs/promises";
import path from "node:path";
import { pool } from "./db";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");

export const UUID = /^[0-9a-f-]{36}$/i;

export type Membership = { kind: "direct" | "group"; title: string | null; role: "admin" | "member"; disappearSecs: number | null; encrypted: boolean; keyVersion: number };

/** Returns my membership in a conversation, or null when it does not exist or I am not in it. */
export async function membership(convId: string, userId: string): Promise<Membership | null> {
  if (!UUID.test(convId)) return null;
  const { rows } = await pool.query(
    `SELECT c.kind, c.title, m.role, c.disappear_secs AS "disappearSecs", c.encrypted, c.key_version AS "keyVersion" FROM conversations c
     JOIN conversation_members m ON m.conversation_id = c.id AND m.user_id = $2 WHERE c.id = $1`,
    [convId, userId],
  );
  return rows[0] ?? null;
}

/** True when either person has blocked the other. */
export async function isBlocked(a: string, b: string): Promise<boolean> {
  const r = await pool.query("SELECT 1 FROM blocks WHERE (user_id = $1 AND blocked_id = $2) OR (user_id = $2 AND blocked_id = $1)", [a, b]);
  return !!r.rowCount;
}

export async function memberIds(convId: string): Promise<string[]> {
  const { rows } = await pool.query("SELECT user_id FROM conversation_members WHERE conversation_id = $1", [convId]);
  return rows.map((r) => r.user_id);
}

export async function otherMembers(convId: string, userId: string) {
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.last_seen, u.show_last_seen FROM conversation_members m JOIN users u ON u.id = m.user_id
     WHERE m.conversation_id = $1 AND m.user_id <> $2`,
    [convId, userId],
  );
  return rows as { id: string; username: string; display_name: string; last_seen: string | null; show_last_seen: boolean }[];
}

/** Deletes disappearing messages whose time is up, together with their attached files. */
export async function purgeExpired(convId: string) {
  const { rows } = await pool.query(
    "DELETE FROM messages WHERE conversation_id = $1 AND expires_at IS NOT NULL AND expires_at <= now() RETURNING attachment_id",
    [convId],
  );
  for (const r of rows) {
    if (!r.attachment_id) continue;
    const a = await pool.query("DELETE FROM attachments WHERE id = $1 RETURNING id", [r.attachment_id]);
    if (a.rows[0]) await unlink(path.join(UPLOAD_DIR, a.rows[0].id)).catch(() => {});
  }
}

/** The direct conversation between two people, created when it doesn't exist yet. */
export async function directConversation(x: string, y: string): Promise<{ id: string; encrypted: boolean }> {
  const [a, b] = x < y ? [x, y] : [y, x];
  const find = async () => (await pool.query("SELECT id, encrypted FROM conversations WHERE user_a = $1 AND user_b = $2", [a, b])).rows[0];
  let conv = await find();
  if (conv) return conv;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ins = await client.query("INSERT INTO conversations (user_a, user_b) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id", [a, b]);
    if (ins.rows[0]) await client.query("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2), ($1, $3)", [ins.rows[0].id, a, b]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  conv = await find();
  return conv;
}
