import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { checkEmailCode, normalizeEmail } from "@/server/emailcode";

// Add the email to my account, step 2: the emailed code is right, so save the address as verified.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const body = await readJson(req);
  const email = normalizeEmail(body?.email);
  const code = String(body?.code ?? "").trim();
  if (!email || !/^[0-9]{6}$/.test(code)) return fail("Enter the 6-digit code from your email.");
  if (tooMany(`addemail-v:${me.id}`, 15)) return fail("Too many attempts. Try again later.", 429);
  const p = await checkEmailCode(email, "addemail", code);
  if (!p || p.userId !== me.id) return fail("That code is wrong or has expired.", 401);
  try {
    await pool.query("UPDATE users SET email = $2, email_verified = true WHERE id = $1", [me.id, email]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return fail("That email is already used by another account.", 409);
    throw e;
  }
  return json({ ok: true });
}
