import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { checkPin, hashPin, sessionUnlocked, validPin } from "@/server/chatlock";

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const has = !!(await pool.query("SELECT 1 FROM users WHERE id = $1 AND chat_pin_hash IS NOT NULL", [me.id])).rowCount;
  return json({ hasPin: has, unlocked: has && (await sessionUnlocked(req)) });
}

// Set a chat PIN (4-8 digits), or change it by giving the current one.
export async function PUT(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`pin:${me.id}`, 20)) return fail("Too many tries. Wait a few minutes.", 429);
  const b = await readJson(req);
  if (!validPin(b?.pin)) return fail("Use a PIN of 4 to 8 digits.");
  const cur = (await pool.query("SELECT chat_pin_hash FROM users WHERE id = $1", [me.id])).rows[0]?.chat_pin_hash as string | null;
  if (cur && !checkPin(String(b?.current ?? ""), cur)) return fail("Your current PIN is wrong.", 403);
  await pool.query("UPDATE users SET chat_pin_hash = $2 WHERE id = $1", [me.id, hashPin(b.pin)]);
  return json({ ok: true });
}

// Remove the PIN. Every locked chat becomes a normal chat again.
export async function DELETE(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`pin:${me.id}`, 20)) return fail("Too many tries. Wait a few minutes.", 429);
  const b = await readJson(req);
  const cur = (await pool.query("SELECT chat_pin_hash FROM users WHERE id = $1", [me.id])).rows[0]?.chat_pin_hash as string | null;
  if (!cur) return json({ ok: true });
  if (!checkPin(String(b?.pin ?? ""), cur)) return fail("That PIN is wrong.", 403);
  await pool.query("UPDATE users SET chat_pin_hash = NULL WHERE id = $1", [me.id]);
  await pool.query("UPDATE conversation_members SET locked = false WHERE user_id = $1", [me.id]);
  return json({ ok: true });
}
