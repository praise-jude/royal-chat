import { lockedResponse } from "@/server/chatlock";
import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";

// Find messages in one chat by text (newest first, max 30).
export async function GET(req: Request, ctx: RouteContext<"/api/conversations/[id]/search">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);
  {
    const lk = await lockedResponse(req, id, me.id);
    if (lk) return lk;
  }
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json({ results: [] });
  const like = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
  const { rows } = await pool.query(
    `SELECT m.id, m.sender_id, m.body, m.created_at, u.display_name FROM messages m JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = $1 AND m.deleted_at IS NULL AND (m.expires_at IS NULL OR m.expires_at > now()) AND NOT m.enc AND m.body ILIKE $2
     ORDER BY m.id DESC LIMIT 30`,
    [id, like],
  );
  return json({ results: rows.map((r) => ({ id: Number(r.id), mine: r.sender_id === me.id, sender: r.display_name, body: r.body.slice(0, 200), at: r.created_at })) });
}
