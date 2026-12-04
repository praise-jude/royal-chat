import { currentSessionId, fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Lock the locked chats again right away on this device.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  await pool.query("UPDATE sessions SET lock_until = NULL WHERE token_hash = $1", [currentSessionId(req)]);
  return json({ ok: true });
}
