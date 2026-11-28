import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

// Create a group. The creator is its first admin. Body: { name, usernames: string[] }
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const body = await readJson(req);
  const name = String(body?.name ?? "").trim();
  if (name.length < 1 || name.length > 80) return fail("Give the group a name (up to 80 characters).");
  const names = Array.isArray(body?.usernames) ? [...new Set(body.usernames.map((u) => String(u).trim().toLowerCase()))].slice(0, 255) : [];
  const { rows: users } = await pool.query("SELECT id FROM users WHERE username = ANY($1) AND id <> $2", [names, me.id]);
  if (!users.length) return fail("Add at least one other person.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const c = await client.query("INSERT INTO conversations (kind, title, created_by) VALUES ('group', $1, $2) RETURNING id", [name, me.id]);
    const id = c.rows[0].id as string;
    await client.query("INSERT INTO conversation_members (conversation_id, user_id, role) VALUES ($1, $2, 'admin')", [id, me.id]);
    for (const u of users) await client.query("INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)", [id, u.id]);
    await client.query("COMMIT");
    return json({ id }, 201);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
