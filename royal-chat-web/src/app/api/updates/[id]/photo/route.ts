import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { CAN_SEE } from "@/server/status";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "status");

export async function GET(req: Request, ctx: RouteContext<"/api/updates/[id]/photo">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return fail("Not found.", 404);
  const s = (await pool.query(`SELECT s.photo_mime FROM statuses s WHERE s.id = $2 AND s.photo_mime IS NOT NULL AND s.created_at > now() - interval '24 hours' AND (NOT s.hidden OR s.user_id = $1) AND ${CAN_SEE}`, [me.id, id])).rows[0];
  if (!s) return fail("Not found.", 404);
  try {
    return new Response(await readFile(path.join(DIR, String(id))), { headers: { "content-type": s.photo_mime, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, max-age=3600" } });
  } catch {
    return fail("Not found.", 404);
  }
}

// Delete my own status (and its picture).
export async function DELETE(req: Request, ctx: RouteContext<"/api/updates/[id]/photo">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) return fail("Not found.", 404);
  const r = await pool.query("DELETE FROM statuses WHERE id = $1 AND user_id = $2 RETURNING photo_mime", [id, me.id]);
  if (!r.rowCount) return fail("Not found.", 404);
  if (r.rows[0].photo_mime) await unlink(path.join(DIR, String(id))).catch(() => {});
  return json({ ok: true });
}
