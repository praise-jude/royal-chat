import { fail, getUser, json, readJson } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";
import { isBlocked, membership, otherMembers } from "@/server/conv";
import { moderate } from "@/server/moderation";
import { notifyMembers } from "@/server/notify";

// Creates a poll: a message plus its options. Polls are readable by the server, so they are not allowed in encrypted chats.
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/polls">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const ge = await gateError(me.id, "polls");
  if (ge) return fail(ge, 403);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  if (mem.encrypted) return fail("Polls can't be used in end-to-end encrypted chats.", 400);
  if (mem.kind === "direct") {
    const o = (await otherMembers(id, me.id))[0];
    if (o && (await isBlocked(me.id, o.id))) return fail("You can't message this person.", 403);
  }
  const b = await readJson(req);
  const question = String(b?.question ?? "").trim();
  const options = Array.isArray(b?.options) ? b.options.map((x: unknown) => String(x ?? "").trim()).filter(Boolean) : [];
  if (!question || question.length > 200) return fail("Write a question (up to 200 characters).");
  if (options.length < 2 || options.length > 10) return fail("A poll needs 2 to 10 options.");
  if (options.some((o: string) => o.length > 100)) return fail("Each option must be at most 100 characters.");
  if (new Set(options.map((o: string) => o.toLowerCase())).size !== options.length) return fail("Options must be different.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const m = (
      await client.query(
        "INSERT INTO messages (conversation_id, sender_id, body, expires_at) VALUES ($1, $2, $3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + make_interval(secs => $4::int) END) RETURNING id, created_at",
        [id, me.id, `📊 ${question}`, mem.disappearSecs],
      )
    ).rows[0];
    await client.query("INSERT INTO polls (message_id, question, options, multi) VALUES ($1, $2, $3::jsonb, $4)", [m.id, question, JSON.stringify(options), b?.multi === true]);
    await client.query("COMMIT");
    void moderate(me.id, "message", `${question} ${options.join(" ")}`, { conversationId: id, ref: String(m.id) });
    void notifyMembers(id, me, mem.kind === "group" ? (mem.title ?? "Group") : null, `📊 Poll: ${question}`);
    return json({ message: { id: Number(m.id), at: m.created_at } }, 201);
  } catch {
    await client.query("ROLLBACK").catch(() => {});
    return fail("Could not create the poll.", 500);
  } finally {
    client.release();
  }
}
