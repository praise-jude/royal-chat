import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { CAN_SEE } from "@/server/status";

// Mark a status as viewed, but only if it is one I am allowed to see (mine, or from someone I chat with).
export async function POST(req: Request, ctx: RouteContext<"/api/updates/[id]/view">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return fail("Status not found.", 404);
  await pool.query(
    `INSERT INTO status_views (status_id, viewer_id)
     SELECT s.id, $1 FROM statuses s
     WHERE s.id = $2 AND s.created_at > now() - interval '24 hours' AND ${CAN_SEE}
     ON CONFLICT DO NOTHING`,
    [me.id, id],
  );
  return json({ ok: true });
}
