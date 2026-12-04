import { clientIp, createSession, fail, json, readJson, sessionCookie, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { checkEmailCode, normalizeEmail } from "@/server/emailcode";

// Sign in with an emailed code, step 2. Entering the code also proves the email is theirs.
export async function POST(req: Request) {
  const body = await readJson(req);
  const email = normalizeEmail(body?.email);
  const code = String(body?.code ?? "").trim();
  if (!email || !/^[0-9]{6}$/.test(code)) return fail("Enter the 6-digit code from your email.");
  if (tooMany(`email-lv:${clientIp(req)}`, 30) || tooMany(`email-lv-id:${email}`, 12)) return fail("Too many attempts. Try again later.", 429);
  if (!(await checkEmailCode(email, "login", code))) return fail("That code is wrong or has expired.", 401);
  const u = (await pool.query("UPDATE users SET email_verified = true WHERE email = $1 AND NOT suspended RETURNING id, username, display_name", [email])).rows[0];
  if (!u) return fail("That code is wrong or has expired.", 401);
  const token = await createSession(u.id, req.headers.get("user-agent"));
  return json({ token, user: { id: u.id, username: u.username, displayName: u.display_name } }, 200, { "Set-Cookie": sessionCookie(token) });
}
