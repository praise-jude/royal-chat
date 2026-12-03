import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/reports/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const id = Number((await ctx.params).id);
  const status = String((await readJson(req))?.status ?? "");
  if (!Number.isSafeInteger(id) || !["open", "resolved", "dismissed"].includes(status)) return fail("Bad request.");
  const r = await pool.query("UPDATE reports SET status = $2 WHERE id = $1 RETURNING target_id", [id, status]);
  if (!r.rowCount) return fail("Not found.", 404);
  await audit(admin.id, `report-${status}`, r.rows[0].target_id, `#${id}`);
  return json({ ok: true });
}
