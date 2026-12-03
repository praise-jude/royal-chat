import { currentSessionId, fail, getUser, hashPassword, json, readJson, tooMany, verifyPassword } from "@/server/auth";
import { pool } from "@/server/db";

// Change my password (or set one if I signed up with a phone number). Other devices are signed out.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`pw:${me.id}`, 8)) return fail("Too many attempts. Try again later.", 429);
  const b = await readJson(req);
  const next = String(b?.password ?? "");
  if (next.length < 8 || next.length > 200) return fail("New password must be at least 8 characters.");
  const cur = (await pool.query("SELECT password_hash FROM users WHERE id = $1", [me.id])).rows[0]?.password_hash as string | null;
  if (cur && !(await verifyPassword(String(b?.current ?? ""), cur))) return fail("Your current password is wrong.", 401);
  await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1", [me.id, await hashPassword(next)]);
  await pool.query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [me.id, currentSessionId(req)]);
  return json({ ok: true });
}
