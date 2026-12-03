import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";
import { isOnline } from "@/server/typing";

export async function GET(req: Request, ctx: RouteContext<"/api/conversations/[id]/members">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.last_seen, u.avatar_v, u.verified, m.role FROM conversation_members m JOIN users u ON u.id = m.user_id
     WHERE m.conversation_id = $1 ORDER BY m.role, m.joined_at`,
    [id],
  );
  return json({
    kind: mem.kind,
    title: mem.title,
    myRole: mem.role,
    encrypted: mem.encrypted,
    members: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, role: r.role, avatarV: r.avatar_v, verified: r.verified, online: isOnline(r.last_seen), me: r.id === me.id })),
  });
}

// Admins add people by username.
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/members">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  if (mem.kind !== "group") return fail("Only groups have members to add.");
  if (mem.role !== "admin") return fail("Only admins can add people.", 403);
  const body = await readJson(req);
  const u = (await pool.query("SELECT id, public_key FROM users WHERE username = $1", [String(body?.username ?? "").trim().toLowerCase()])).rows[0];
  if (!u) return fail("No such user.", 404);
  if (mem.encrypted && !u.public_key) return fail("That person hasn't set up encryption yet. Ask them to open Royal Chat first.");
  const count = (await pool.query("SELECT count(*)::int AS n FROM conversation_members WHERE conversation_id = $1", [id])).rows[0].n;
  if (count >= 256) return fail("Groups are limited to 256 people.");
  await pool.query(
    "INSERT INTO conversation_members (conversation_id, user_id, last_read_id) VALUES ($1, $2, (SELECT COALESCE(max(id), 0) FROM messages WHERE conversation_id = $1)) ON CONFLICT DO NOTHING",
    [id, u.id],
  );
  return json({ ok: true }, 201);
}
