import { currentSessionId, fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { UNLOCK_MINUTES, checkPin } from "@/server/chatlock";

// Enter the PIN to open locked chats on this device for a few minutes.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`pinopen:${me.id}`, 15)) return fail("Too many wrong PINs. Wait a few minutes.", 429);
  const b = await readJson(req);
  const cur = (await pool.query("SELECT chat_pin_hash FROM users WHERE id = $1", [me.id])).rows[0]?.chat_pin_hash as string | null;
  if (!cur) return fail("You haven't set a chat PIN yet.", 400);
  if (!checkPin(String(b?.pin ?? ""), cur)) return fail("Wrong PIN.", 403);
  await pool.query("UPDATE sessions SET lock_until = now() + make_interval(mins => $2) WHERE token_hash = $1", [currentSessionId(req), UNLOCK_MINUTES]);
  return json({ ok: true, minutes: UNLOCK_MINUTES });
}
