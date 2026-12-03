import { fail, getUser, json, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { normalizePhone } from "@/server/phone";

// Find people to chat with: by username or name (partial), or by their exact phone number or email address.
// Phone and email only match exactly (and only for people who allow it), so nobody can browse or harvest them.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const raw = new URL(req.url).searchParams.get("q")?.trim().toLowerCase() ?? "";
  const q = raw.replace(/^@/, "");
  const cols = "id, username, display_name, avatar_v, verified";
  const out = (rows: Record<string, unknown>[]) => json({ users: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified })) });

  const phone = normalizePhone(q);
  const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q);
  if (phone || isEmail) {
    if (tooMany(`lookup:${me.id}`, 40)) return fail("Too many lookups. Try again in a few minutes.", 429);
    const { rows } = await pool.query(`SELECT ${cols} FROM users WHERE id <> $1 AND findable AND ${phone ? "phone = $2" : "email = $2"}`, [me.id, phone ?? q]);
    return out(rows);
  }

  if (q.length < 2) return json({ users: [] });
  const esc = q.replace(/[\%_]/g, "\$&");
  // Matches anywhere in the username or name, with names that start with the search shown first.
  const { rows } = await pool.query(
    `SELECT ${cols} FROM users
     WHERE id <> $1 AND (username LIKE $2 OR lower(display_name) LIKE $2)
     ORDER BY (username LIKE $3 OR lower(display_name) LIKE $3) DESC, username LIMIT 20`,
    [me.id, `%${esc}%`, `${esc}%`],
  );
  return out(rows);
}
