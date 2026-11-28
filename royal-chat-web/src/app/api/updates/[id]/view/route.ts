import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Mark a status as viewed, but only if it is one I am allowed to see (mine, or from someone I chat with).
export async function POST(req: Request, ctx: RouteContext<"/api/updates/[id]/view">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return fail("Status not found.", 404);
  await pool.query(
    `INSERT INTO status_views (status_id, viewer_id)
     SELECT s.id, $2 FROM statuses s
     WHERE s.id = $1 AND s.created_at > now() - interval '24 hours'
       AND (s.user_id = $2 OR s.user_id IN (
              SELECT CASE WHEN user_a = $2 THEN user_b ELSE user_a END
              FROM conversations WHERE user_a = $2 OR user_b = $2))
     ON CONFLICT DO NOTHING`,
    [id, me.id],
  );
  return json({ ok: true });
}
