import { clientIp, fail, getUser, json, readJson, tooMany, verifyPassword } from "@/server/auth";
import { pool } from "@/server/db";

// Accounts I can switch between without logging in again.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query("SELECT u.id, u.username, u.display_name, u.avatar_v, u.verified FROM account_links l JOIN users u ON u.id = l.linked_id WHERE l.user_id = $1 AND NOT u.suspended ORDER BY u.display_name", [me.id]);
  return json({ accounts: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified })) });
}

// Add another account: prove it's yours with its username (or email) and password, then switch between both from now on.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`addacct:${me.id}`, 8) || tooMany(`addacct-ip:${clientIp(req)}`, 20)) return fail("Too many attempts. Try again later.", 429);
  const b = await readJson(req);
  const ident = String(b?.username ?? "").trim().toLowerCase();
  const u = (await pool.query("SELECT id, username, display_name, avatar_v, password_hash, suspended FROM users WHERE username = $1 OR email = $1", [ident])).rows[0];
  if (!u || !(await verifyPassword(String(b?.password ?? ""), u.password_hash ?? ""))) return fail("Wrong username or password.", 401);
  if (u.suspended) return fail("That account has been suspended.", 403);
  if (u.id === me.id) return fail("You're already signed in to that account.");
  await pool.query("INSERT INTO account_links (user_id, linked_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING", [me.id, u.id]);
  return json({ account: { id: u.id, username: u.username, displayName: u.display_name, avatarV: u.avatar_v } }, 201);
}
