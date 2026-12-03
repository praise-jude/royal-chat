import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { consumePhoneCode, maskPhone, normalizePhone } from "@/server/phone";

export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  const phone = normalizePhone(b?.phone);
  const code = String(b?.code ?? "").trim();
  if (!phone || !/^[0-9]{6}$/.test(code)) return fail("Enter the 6-digit code.");
  if (tooMany(`addphone-v:${me.id}`, 10)) return fail("Too many attempts. Try again later.", 429);
  if (!(await consumePhoneCode(phone, code))) return fail("That code is wrong or has expired.", 401);
  try {
    await pool.query("UPDATE users SET phone = $2 WHERE id = $1", [me.id, phone]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return fail("That number is already on another account.", 409);
    throw e;
  }
  return json({ phoneHint: maskPhone(phone) });
}
