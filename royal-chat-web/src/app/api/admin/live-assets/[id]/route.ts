import { unlink } from "node:fs/promises";
import path from "node:path";
import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "live-assets");

// Switch an asset on or off.
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/live-assets/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const active = (await readJson(req))?.active;
  if (typeof active !== "boolean") return fail("Bad request.");
  const r = await pool.query("UPDATE live_assets SET active = $2 WHERE id = $1 RETURNING name", [id, active]);
  if (!r.rowCount) return fail("Not found.", 404);
  await audit(admin.id, active ? "live-asset-on" : "live-asset-off", null, r.rows[0].name);
  return json({ ok: true });
}

// Delete an uploaded asset (built-in sound effects can only be switched off).
export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/live-assets/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const r = await pool.query("DELETE FROM live_assets WHERE id = $1 AND slug IS NULL RETURNING name", [id]);
  if (!r.rowCount) return fail("Not found, or it is a built-in sound (switch it off instead).", 404);
  await unlink(path.join(DIR, id)).catch(() => {});
  await audit(admin.id, "live-asset-delete", null, r.rows[0].name);
  return json({ ok: true });
}
