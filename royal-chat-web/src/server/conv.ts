import { pool } from "./db";

export const UUID = /^[0-9a-f-]{36}$/i;

export type Membership = { kind: "direct" | "group"; title: string | null; role: "admin" | "member" };

/** Returns my membership in a conversation, or null when it does not exist or I am not in it. */
export async function membership(convId: string, userId: string): Promise<Membership | null> {
  if (!UUID.test(convId)) return null;
  const { rows } = await pool.query(
    `SELECT c.kind, c.title, m.role FROM conversations c
     JOIN conversation_members m ON m.conversation_id = c.id AND m.user_id = $2 WHERE c.id = $1`,
    [convId, userId],
  );
  return rows[0] ?? null;
}

export async function memberIds(convId: string): Promise<string[]> {
  const { rows } = await pool.query("SELECT user_id FROM conversation_members WHERE conversation_id = $1", [convId]);
  return rows.map((r) => r.user_id);
}

export async function otherMembers(convId: string, userId: string) {
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.last_seen FROM conversation_members m JOIN users u ON u.id = m.user_id
     WHERE m.conversation_id = $1 AND m.user_id <> $2`,
    [convId, userId],
  );
  return rows as { id: string; username: string; display_name: string; last_seen: string | null }[];
}
