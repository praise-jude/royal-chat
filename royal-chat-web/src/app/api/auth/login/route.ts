import { clientIp, createSession, fail, json, readJson, sessionCookie, tooMany, verifyPassword } from "@/server/auth";
import { pool } from "@/server/db";
import { normalizePhone } from "@/server/phone";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("Send JSON.");
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (tooMany(`login:${clientIp(req)}:${username}`)) return fail("Too many attempts. Try again later.", 429);

  // The sign-in name can be a username, an email or a phone number (07…, 08…, 09… or +country code).
  const phone = normalizePhone(body.username);
  const { rows } = await pool.query("SELECT id, username, display_name, password_hash, suspended FROM users WHERE username = $1 OR email = $1 OR ($2::text IS NOT NULL AND phone = $2) ORDER BY (username = $1) DESC LIMIT 1", [
    username,
    phone,
  ]);
  const u = rows[0];
  if (u && !u.password_hash) return fail("This account has no password yet. Use “Sign in with a text-message code” instead.", 401);
  // Same message whether the user or the password is wrong.
  if (!u || !(await verifyPassword(password, u.password_hash ?? ""))) return fail("Wrong username, email or password.", 401);

  if (u.suspended) return fail("This account has been suspended. Contact support.", 403);
  const token = await createSession(u.id, req.headers.get("user-agent"));
  return json({ token, user: { id: u.id, username: u.username, displayName: u.display_name } }, 200, {
    "Set-Cookie": sessionCookie(token),
  });
}
