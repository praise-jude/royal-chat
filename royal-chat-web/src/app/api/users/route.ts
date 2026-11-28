import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Find people to message by username or display name (prefix match, max 20).
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const q = new URL(req.url).searchParams.get("q")?.trim().toLowerCase() ?? "";
  if (q.length < 2) return json({ users: [] });
  const like = q.replace(/[\\%_]/g, "\\$&") + "%";
  const { rows } = await pool.query(
    `SELECT id, username, display_name FROM users
     WHERE id <> $1 AND (username LIKE $2 OR lower(display_name) LIKE $2)
     ORDER BY username LIMIT 20`,
    [me.id, like],
  );
  return json({ users: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name })) });
}
