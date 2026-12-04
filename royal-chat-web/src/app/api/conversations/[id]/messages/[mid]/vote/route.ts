import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";

// Toggles my vote on a poll option. Single-choice polls move my vote; multi-choice polls add or remove it.
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages/[mid]/vote">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id, mid } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);
  const b = await readJson(req);
  const idx = Number(b?.option);
  const poll = (
    await pool.query(
      `SELECT p.options, p.multi FROM polls p JOIN messages m ON m.id = p.message_id
       WHERE p.message_id = $1 AND m.conversation_id = $2 AND m.deleted_at IS NULL`,
      [mid, id],
    )
  ).rows[0];
  if (!poll) return fail("Poll not found.", 404);
  if (!Number.isInteger(idx) || idx < 0 || idx >= poll.options.length) return fail("Pick one of the options.");
  const had = (await pool.query("SELECT 1 FROM poll_votes WHERE message_id = $1 AND user_id = $2 AND option_idx = $3", [mid, me.id, idx])).rowCount;
  // Single choice: clear my other votes first. Tapping the option I already chose removes my vote.
  if (!poll.multi) await pool.query("DELETE FROM poll_votes WHERE message_id = $1 AND user_id = $2", [mid, me.id]);
  else if (had) await pool.query("DELETE FROM poll_votes WHERE message_id = $1 AND user_id = $2 AND option_idx = $3", [mid, me.id, idx]);
  if (!had) await pool.query("INSERT INTO poll_votes (message_id, user_id, option_idx) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [mid, me.id, idx]);
  return json({ ok: true });
}
