import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/live-packs/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const active = (await readJson(req))?.active;
  if (typeof active !== "boolean") return fail("Bad request.");
  const r = await pool.query("UPDATE live_packs SET active = $2 WHERE id = $1 RETURNING name", [id, active]);
  if (!r.rowCount) return fail("Not found.", 404);
  await audit(admin.id, active ? "live-pack-on" : "live-pack-off", null, r.rows[0].name);
  return json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/live-packs/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const r = await pool.query("DELETE FROM live_packs WHERE id = $1 RETURNING name", [id]);
  if (!r.rowCount) return fail("Not found.", 404);
  await audit(admin.id, "live-pack-delete", null, r.rows[0].name);
  return json({ ok: true });
}
