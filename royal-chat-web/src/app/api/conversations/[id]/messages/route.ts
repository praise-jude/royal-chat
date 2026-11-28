import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

const UUID = /^[0-9a-f-]{36}$/i;

async function membership(convId: string, userId: string) {
  if (!UUID.test(convId)) return false;
  const { rowCount } = await pool.query("SELECT 1 FROM conversations WHERE id = $1 AND (user_a = $2 OR user_b = $2)", [
    convId,
    userId,
  ]);
  return !!rowCount;
}

export async function GET(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);

  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  // Opening a chat marks the other person's messages as read.
  await pool.query(
    "UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL",
    [id, me.id],
  );
  const { rows } = await pool.query(
    `SELECT id, sender_id, body, created_at, read_at FROM (
       SELECT * FROM messages WHERE conversation_id = $1 AND id > $2 ORDER BY id DESC LIMIT 200
     ) t ORDER BY id`,
    [id, after],
  );
  return json({
    messages: rows.map((r) => ({
      id: Number(r.id),
      mine: r.sender_id === me.id,
      body: r.body,
      at: r.created_at,
      read: !!r.read_at,
    })),
  });
}

export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);

  const body = await readJson(req);
  const text = String(body?.body ?? "").trim();
  if (text.length < 1 || text.length > 4000) return fail("Message must be 1-4000 characters.");

  const { rows } = await pool.query(
    "INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3) RETURNING id, created_at",
    [id, me.id, text],
  );
  return json({ message: { id: Number(rows[0].id), mine: true, body: text, at: rows[0].created_at, read: false } }, 201);
}
