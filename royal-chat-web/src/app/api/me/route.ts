import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

async function profile(id: string) {
  const r = (await pool.query("SELECT id, username, display_name, about, avatar_v FROM users WHERE id = $1", [id])).rows[0];
  return { id: r.id, username: r.username, displayName: r.display_name, about: r.about ?? "", avatarV: r.avatar_v as number };
}

export async function GET(req: Request) {
  const user = await getUser(req);
  return user ? json({ user: await profile(user.id) }) : fail("Not signed in.", 401);
}

// Edit my display name and "about" line.
export async function PATCH(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  if (!b) return fail("Send JSON.");
  if (b.displayName !== undefined) {
    const n = String(b.displayName).trim();
    if (n.length < 1 || n.length > 60) return fail("Name must be 1-60 characters.");
    await pool.query("UPDATE users SET display_name = $2 WHERE id = $1", [me.id, n]);
  }
  if (b.about !== undefined) {
    const a = String(b.about).trim();
    if (a.length > 140) return fail("About must be at most 140 characters.");
    await pool.query("UPDATE users SET about = $2 WHERE id = $1", [me.id, a || null]);
  }
  return json({ user: await profile(me.id) });
}
