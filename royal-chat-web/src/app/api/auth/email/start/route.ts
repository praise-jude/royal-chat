import { clientIp, fail, hashPassword, json, readJson, tooMany } from "@/server/auth";
import { normalizeEmail, sendEmailCode } from "@/server/emailcode";
import { mailEnabled } from "@/server/mail";
import { emailInUse } from "@/server/oneaccount";

// Sign up with an email, step 1: check the details, then email a 6-digit code. The account is only created once the code is entered.
export async function POST(req: Request) {
  if (!mailEnabled() || !process.env.OTP_SECRET) return fail("Email sign-up isn't switched on yet. Please try again soon.", 503);
  const body = await readJson(req);
  if (!body) return fail("Send JSON.");
  if (tooMany(`email-ip:${clientIp(req)}`, 20)) return fail("Too many attempts. Try again later.", 429);
  const email = normalizeEmail(body.email);
  const displayName = String(body.displayName ?? "").trim();
  const password = String(body.password ?? "");
  if (!email) return fail("Enter a valid email address.");
  if (displayName.length < 1 || displayName.length > 60) return fail("Display name must be 1-60 characters.");
  if (password.length < 8 || password.length > 200) return fail("Password must be at least 8 characters.");
  if (await emailInUse(email)) return fail("That email already has an account. Each person can have only one account. Log in instead.", 409);
  try {
    const refused = await sendEmailCode(email, "signup", { displayName, passwordHash: await hashPassword(password), ref: typeof body.ref === "string" ? body.ref.slice(0, 60) : "" });
    if (refused) return fail(refused, 429);
  } catch {
    return fail("Couldn't send the email right now. Check the address and try again in a minute.", 503);
  }
  return json({ sent: true });
}
