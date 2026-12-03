import { clientIp, createSession, fail, json, readJson, sessionCookie, tooMany, verifyPassword } from "@/server/auth";
import { pool } from "@/server/db";

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("Send JSON.");
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (tooMany(`login:${clientIp(req)}:${username}`)) return fail("Too many attempts. Try again later.", 429);

  const { rows } = await pool.query("SELECT id, username, display_name, password_hash, suspended FROM users WHERE username = $1 OR email = $1", [
    username,
  ]);
  const u = rows[0];
  // Same message whether the user or the password is wrong.
  if (!u || !(await verifyPassword(password, u.password_hash ?? ""))) return fail("Wrong username, email or password.", 401);

  if (u.suspended) return fail("This account has been suspended. Contact support.", 403);
  const token = await createSession(u.id, req.headers.get("user-agent"));
  return json({ token, user: { id: u.id, username: u.username, displayName: u.display_name } }, 200, {
    "Set-Cookie": sessionCookie(token),
  });
}
