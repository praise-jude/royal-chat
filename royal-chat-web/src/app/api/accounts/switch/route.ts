import { createSession, fail, getUser, json, readJson, sessionCookie } from "@/server/auth";
import { pool } from "@/server/db";

// Switch to one of my linked accounts.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = String((await readJson(req))?.id ?? "");
  const t = (await pool.query("SELECT u.id, u.username, u.display_name FROM account_links l JOIN users u ON u.id = l.linked_id WHERE l.user_id = $1 AND l.linked_id::text = $2 AND NOT u.suspended", [me.id, id])).rows[0];
  if (!t) return fail("That account isn't linked. Add it first.", 404);
  const token = await createSession(t.id, req.headers.get("user-agent"));
  return json({ token, user: { id: t.id, username: t.username, displayName: t.display_name } }, 200, { "Set-Cookie": sessionCookie(token) });
}
