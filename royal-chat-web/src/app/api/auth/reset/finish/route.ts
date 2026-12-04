import { clientIp, createSession, fail, hashPassword, json, readJson, sessionCookie, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { accountForReset, consumePhoneCode } from "@/server/phone";
import { checkEmailCode, normalizeEmail } from "@/server/emailcode";

// Step 2: check the texted code, set a new password, sign out every other device and sign in here.
export async function POST(req: Request) {
  const body = await readJson(req);
  const id = String(body?.identifier ?? "").trim();
  const code = String(body?.code ?? "").trim();
  const password = String(body?.password ?? "");
  if (!id || !/^[0-9]{6}$/.test(code)) return fail("Enter the 6-digit code.");
  if (password.length < 8 || password.length > 200) return fail("Password must be at least 8 characters.");
  if (tooMany(`reset-fin:${clientIp(req)}`, 15) || tooMany(`reset-fin-id:${id.toLowerCase()}`, 8)) return fail("Too many attempts. Try again later.", 429);
  let acct: { id: string } | null = null;
  if (id.includes("@")) {
    const email = normalizeEmail(id);
    const ok = email && (await checkEmailCode(email, "reset", code));
    acct = ok ? ((await pool.query("SELECT id FROM users WHERE email = $1 AND NOT suspended", [email])).rows[0] ?? null) : null;
    if (acct) await pool.query("UPDATE users SET email_verified = true WHERE id = $1", [acct.id]);
  } else {
    const a = await accountForReset(id);
    acct = a && (await consumePhoneCode(a.phone, code)) ? a : null;
  }
  if (!acct) return fail("That code is wrong or has expired.", 401);
  await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1", [acct.id, await hashPassword(password)]);
  await pool.query("DELETE FROM sessions WHERE user_id = $1", [acct.id]);
  const u = (await pool.query("SELECT id, username, display_name FROM users WHERE id = $1", [acct.id])).rows[0];
  const token = await createSession(u.id, req.headers.get("user-agent"));
  return json({ token, user: { id: u.id, username: u.username, displayName: u.display_name } }, 200, { "Set-Cookie": sessionCookie(token) });
}
