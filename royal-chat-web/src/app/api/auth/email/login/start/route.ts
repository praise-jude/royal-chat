import { clientIp, fail, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { normalizeEmail, sendEmailCode } from "@/server/emailcode";
import { mailEnabled } from "@/server/mail";

// Sign in with an emailed code (no password needed). The answer never reveals whether an account exists for that email.
export async function POST(req: Request) {
  if (!mailEnabled() || !process.env.OTP_SECRET) return fail("Email codes aren't switched on yet. Please try again soon.", 503);
  const email = normalizeEmail((await readJson(req))?.email);
  if (!email) return fail("Enter a valid email address.");
  if (tooMany(`email-login-ip:${clientIp(req)}`, 20)) return fail("Too many attempts. Try again later.", 429);
  const acct = (await pool.query("SELECT id FROM users WHERE email = $1 AND NOT suspended", [email])).rows[0];
  if (acct) {
    try {
      const refused = await sendEmailCode(email, "login");
      if (refused) return fail(refused, 429);
    } catch {
      return fail("Couldn't send the email right now. Try again in a minute.", 503);
    }
  }
  return json({ sent: true });
}
