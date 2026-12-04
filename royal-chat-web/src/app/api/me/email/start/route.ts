import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { normalizeEmail, sendEmailCode } from "@/server/emailcode";
import { mailEnabled } from "@/server/mail";

// Add (or change) the email on my account, step 1: email a 6-digit code to the new address to prove it is mine.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (!mailEnabled() || !process.env.OTP_SECRET) return fail("Email isn't switched on yet.", 503);
  if (tooMany(`addemail:${me.id}`, 10)) return fail("Too many attempts. Try again later.", 429);
  const email = normalizeEmail((await readJson(req))?.email);
  if (!email) return fail("Enter a valid email address.");
  const owner = (await pool.query("SELECT id FROM users WHERE email = $1", [email])).rows[0];
  if (owner && owner.id !== me.id) return fail("That email is already used by another account.", 409);
  try {
    const refused = await sendEmailCode(email, "addemail", { userId: me.id });
    if (refused) return fail(refused, 429);
  } catch {
    return fail("Couldn't send the email right now. Check the address and try again in a minute.", 503);
  }
  return json({ sent: true });
}
