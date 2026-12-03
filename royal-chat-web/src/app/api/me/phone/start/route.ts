import { clientIp, fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { normalizePhone, sendPhoneCode } from "@/server/phone";
import { smsEnabled } from "@/server/sms";

// Add a recovery phone number to my account: text it a code.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (!smsEnabled() || !process.env.OTP_SECRET) return fail("Phone verification isn't available right now.", 503);
  const phone = normalizePhone((await readJson(req))?.phone);
  if (!phone) return fail("Enter your number with the country code, like +2348012345678.");
  if (tooMany(`addphone:${me.id}`, 5) || tooMany(`addphone-ip:${clientIp(req)}`, 20)) return fail("Too many requests. Try again later.", 429);
  const used = await pool.query("SELECT 1 FROM users WHERE phone = $1 AND id <> $2", [phone, me.id]);
  if (used.rowCount) return fail("That number is already on another account.", 409);
  try {
    await sendPhoneCode(phone);
  } catch {
    return fail("Couldn't send the text message. Check the number and try again.", 502);
  }
  return json({ sent: true });
}
