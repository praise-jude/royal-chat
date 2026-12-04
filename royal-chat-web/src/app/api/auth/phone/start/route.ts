import { randomInt } from "node:crypto";
import { clientIp, fail, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { hashCode, normalizePhone } from "@/server/phone";
import { sendSms, smsEnabled, startVerify, verifyMode } from "@/server/sms";

// Step 1: text a 6-digit code. Always answers the same way whether or not the number already has an account.
export async function POST(req: Request) {
  if (!smsEnabled() || !process.env.OTP_SECRET) return fail("Phone sign-up isn't available yet.", 503);
  const body = await readJson(req);
  const phone = normalizePhone(body?.phone);
  if (!phone) return fail("Enter your number with the country code, like +2348012345678.");
  if (tooMany(`otp-ip:${clientIp(req)}`, 20)) return fail("Too many requests. Try again later.", 429);

  if (verifyMode()) {
    if (tooMany(`otp-phone:${phone}`, 5)) return fail("Too many codes requested. Try again in a few minutes.", 429);
    try {
      await startVerify(phone);
    } catch (e) {
      // Not 502: Cloudflare replaces a 502 from us with its own blank error page.
      const refused = /Twilio Verify 4\d\d/.test((e as Error).message);
      return fail(
        refused
          ? "We couldn't send a code to this number. If the number is right, our text-message service is still in test mode and can only reach approved numbers. Please sign up with your email or username for now."
          : "Couldn't send the text message right now. Try again in a minute, or sign up with your email or username.",
        503,
      );
    }
    return json({ sent: true });
  }

  // Resend rules: at most 1 code per 60 seconds and 5 per hour for each number.
  const prev = (await pool.query("SELECT last_sent, sent_count, window_start FROM phone_codes WHERE phone = $1", [phone])).rows[0];
  if (prev) {
    const since = Date.now() - new Date(prev.last_sent).getTime();
    if (since < 60_000) return fail(`Wait ${Math.ceil((60_000 - since) / 1000)} seconds before asking for another code.`, 429);
    const inWindow = Date.now() - new Date(prev.window_start).getTime() < 3_600_000;
    if (inWindow && prev.sent_count >= 5) return fail("Too many codes requested. Try again in an hour.", 429);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await pool.query(
    `INSERT INTO phone_codes (phone, code_hash, expires_at, attempts, sent_count, window_start, last_sent)
     VALUES ($1, $2, now() + interval '10 minutes', 0, 1, now(), now())
     ON CONFLICT (phone) DO UPDATE SET
       code_hash = $2, expires_at = now() + interval '10 minutes', attempts = 0, last_sent = now(),
       sent_count = CASE WHEN phone_codes.window_start > now() - interval '1 hour' THEN phone_codes.sent_count + 1 ELSE 1 END,
       window_start = CASE WHEN phone_codes.window_start > now() - interval '1 hour' THEN phone_codes.window_start ELSE now() END`,
    [phone, hashCode(phone, code)],
  );
  try {
    await sendSms(phone, `Your Royal Chat code is ${code}. It expires in 10 minutes. Never share it.`);
  } catch {
    await pool.query("DELETE FROM phone_codes WHERE phone = $1", [phone]);
    return fail("Couldn't send the text message right now. Try again in a minute, or sign up with your email or username.", 503);
  }
  return json({ sent: true });
}
