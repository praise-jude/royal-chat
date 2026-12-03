import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { moderate } from "@/server/moderation";
import { maskPhone } from "@/server/phone";

async function profile(id: string) {
  const r = (await pool.query("SELECT id, username, display_name, about, avatar_v, verified, is_admin, phone, read_receipts, show_last_seen, findable, password_hash IS NOT NULL AS has_password FROM users WHERE id = $1", [id])).rows[0];
  return {
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    about: r.about ?? "",
    avatarV: r.avatar_v as number,
    verified: r.verified as boolean,
    isAdmin: r.is_admin as boolean,
    phoneHint: r.phone ? maskPhone(r.phone) : null,
    hasPassword: r.has_password as boolean,
    readReceipts: r.read_receipts as boolean,
    showLastSeen: r.show_last_seen as boolean,
    findable: r.findable as boolean,
  };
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
  if (b.username !== undefined) {
    const u = String(b.username).trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9._]{3,30}$/.test(u)) return fail("Username: 3-30 letters, numbers, dots or underscores.");
    try {
      await pool.query("UPDATE users SET username = $2 WHERE id = $1", [me.id, u]);
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return fail("That username is taken. Try another.", 409);
      throw e;
    }
  }
  if (b.displayName !== undefined) {
    const n = String(b.displayName).trim();
    if (n.length < 1 || n.length > 60) return fail("Name must be 1-60 characters.");
    await pool.query("UPDATE users SET display_name = $2 WHERE id = $1", [me.id, n]);
    void moderate(me.id, "profile", n, { ref: `name:${n.toLowerCase()}` });
  }
  if (b.about !== undefined) {
    const a = String(b.about).trim();
    if (a.length > 140) return fail("About must be at most 140 characters.");
    await pool.query("UPDATE users SET about = $2 WHERE id = $1", [me.id, a || null]);
    if (a) void moderate(me.id, "profile", a, { ref: `about:${a.toLowerCase().slice(0, 60)}` });
  }
  if (typeof b.readReceipts === "boolean") await pool.query("UPDATE users SET read_receipts = $2 WHERE id = $1", [me.id, b.readReceipts]);
  if (typeof b.findable === "boolean") await pool.query("UPDATE users SET findable = $2 WHERE id = $1", [me.id, b.findable]);
  if (typeof b.showLastSeen === "boolean") await pool.query("UPDATE users SET show_last_seen = $2 WHERE id = $1", [me.id, b.showLastSeen]);
  return json({ user: await profile(me.id) });
}
