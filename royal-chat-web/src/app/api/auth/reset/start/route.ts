import { clientIp, fail, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { normalizeEmail, sendEmailCode } from "@/server/emailcode";
import { mailEnabled } from "@/server/mail";
import { accountForReset, sendPhoneCode } from "@/server/phone";
import { smsEnabled } from "@/server/sms";

// Step 1 of a password reset: send a code to the email on the account, or text one to the phone on the account.
// The answer never reveals whether the account exists.
export async function POST(req: Request) {
  const body = await readJson(req);
  const id = String(body?.identifier ?? "").trim();
  if (!id) return fail("Enter your email, username or phone number.");
  if (tooMany(`reset-ip:${clientIp(req)}`, 20) || tooMany(`reset-id:${id.toLowerCase()}`, 5)) return fail("Too many requests. Try again later.", 429);

  if (id.includes("@")) {
    const email = normalizeEmail(id);
    if (!email) return fail("Enter a valid email address.");
    if (!mailEnabled() || !process.env.OTP_SECRET) return fail("Password reset by email isn't switched on yet.", 503);
    if ((await pool.query("SELECT 1 FROM users WHERE email = $1 AND NOT suspended", [email])).rowCount) {
      try {
        const refused = await sendEmailCode(email, "reset");
        if (refused) return fail(refused, 429);
      } catch {
        return fail("Couldn't send the email right now. Try again in a minute.", 503);
      }
    }
    return json({ sent: true });
  }

  if (!smsEnabled() || !process.env.OTP_SECRET) return fail("Password reset by text isn't available right now. Use your email address instead.", 503);
  const acct = await accountForReset(id);
  if (acct) await sendPhoneCode(acct.phone).catch(() => {});
  return json({ sent: true });
}
