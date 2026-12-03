import { currentSessionId, fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

function device(ua: string | null) {
  const u = ua ?? "";
  const os = /Android/i.test(u) ? "Android" : /iPhone|iPad/i.test(u) ? "iOS" : /Windows/i.test(u) ? "Windows" : /Mac OS/i.test(u) ? "Mac" : /Linux/i.test(u) ? "Linux" : /okhttp|Expo|ReactNative/i.test(u) ? "Royal Chat app" : "Unknown device";
  const app = /Edg\//.test(u) ? "Edge" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : /okhttp|Expo|ReactNative/i.test(u) ? "" : "";
  return app ? `${app} on ${os}` : os;
}

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const cur = currentSessionId(req);
  const { rows } = await pool.query("SELECT token_hash, created_at, user_agent FROM sessions WHERE user_id = $1 AND expires_at > now() ORDER BY created_at DESC", [me.id]);
  return json({ sessions: rows.map((r) => ({ id: r.token_hash, device: device(r.user_agent), since: r.created_at, current: r.token_hash === cur })) });
}

// Sign out every device except this one.
export async function DELETE(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  await pool.query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [me.id, currentSessionId(req)]);
  return json({ ok: true });
}
