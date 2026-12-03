import { clientIp, fail, json, readJson, tooMany } from "@/server/auth";
import { accountForReset, sendPhoneCode } from "@/server/phone";
import { smsEnabled } from "@/server/sms";

// Step 1 of a password reset: text a code to the phone number on the account. The answer never reveals whether the account exists.
export async function POST(req: Request) {
  if (!smsEnabled() || !process.env.OTP_SECRET) return fail("Password reset isn't available right now.", 503);
  const body = await readJson(req);
  const id = String(body?.identifier ?? "").trim();
  if (!id) return fail("Enter your username or phone number.");
  if (tooMany(`reset-ip:${clientIp(req)}`, 20) || tooMany(`reset-id:${id.toLowerCase()}`, 5)) return fail("Too many requests. Try again later.", 429);
  const acct = await accountForReset(id);
  if (acct) await sendPhoneCode(acct.phone).catch(() => {});
  return json({ sent: true });
}
