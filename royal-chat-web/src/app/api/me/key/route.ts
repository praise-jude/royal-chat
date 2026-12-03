import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

const B64_32 = /^[A-Za-z0-9+/]{43}=$/;

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const r = (await pool.query("SELECT public_key FROM users WHERE id = $1", [me.id])).rows[0];
  return json({ publicKey: r?.public_key ?? null });
}

// Publish my public encryption key. The private half never leaves my device.
// Replacing an existing key needs reset:true, because chats locked to the old key can't be opened with a new one.
export async function PUT(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  const key = String(b?.publicKey ?? "");
  if (!B64_32.test(key)) return fail("That is not a valid public key.");
  const cur = (await pool.query("SELECT public_key FROM users WHERE id = $1", [me.id])).rows[0]?.public_key as string | null;
  if (cur && cur !== key && b?.reset !== true) return fail("You already have a key. Restore it, or reset it (old secure chats will stay locked).", 409);
  await pool.query("UPDATE users SET public_key = $2 WHERE id = $1", [me.id, key]);
  if (cur && cur !== key) await pool.query("DELETE FROM conversation_keys WHERE user_id = $1", [me.id]);
  return json({ ok: true });
}
