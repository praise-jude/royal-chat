import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Find people to message by username or display name (prefix match, max 20).
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const q = new URL(req.url).searchParams.get("q")?.trim().toLowerCase() ?? "";
  if (q.length < 2) return json({ users: [] });
  const esc = q.replace(/^@/, "").replace(/[\\%_]/g, "\\$&");
  // Matches anywhere in the username or name, with names that start with the search shown first.
  const { rows } = await pool.query(
    `SELECT id, username, display_name, avatar_v, verified FROM users
     WHERE id <> $1 AND (username LIKE $2 OR lower(display_name) LIKE $2)
     ORDER BY (username LIKE $3 OR lower(display_name) LIKE $3) DESC, username LIMIT 20`,
    [me.id, `%${esc}%`, `${esc}%`],
  );
  return json({ users: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified })) });
}
