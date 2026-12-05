import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// My recent calls (newest first): who, voice or video, whether I called or was called, and how it ended.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT c.id, c.conversation_id, c.video, c.started_at, c.duration_secs, c.outcome, (c.caller_id = $1) AS outgoing,
            u.id AS peer_id, u.display_name AS peer_name, u.avatar_v AS peer_avatar_v
       FROM video_calls c JOIN users u ON u.id = CASE WHEN c.caller_id = $1 THEN c.callee_id ELSE c.caller_id END
      WHERE c.caller_id = $1 OR c.callee_id = $1 ORDER BY c.started_at DESC LIMIT 50`,
    [me.id],
  );
  return json({
    calls: rows.map((r) => ({
      id: r.id as string,
      conversationId: r.conversation_id as string | null,
      video: !!r.video,
      at: r.started_at as string,
      secs: r.duration_secs as number,
      outcome: r.outcome as "answered" | "missed" | "declined",
      outgoing: !!r.outgoing,
      peer: { id: r.peer_id as string, name: r.peer_name as string, avatarV: r.peer_avatar_v as number },
    })),
  });
}
