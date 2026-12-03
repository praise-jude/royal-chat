import { unlink } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "catalog");

// Edit an item: name, description, price, or switch it between available / sold out.
export async function PATCH(req: Request, ctx: RouteContext<"/api/business/catalog/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const b = await readJson(req);
  if (!b) return fail("Send JSON.");
  if (!(await pool.query("SELECT 1 FROM catalog_items WHERE id = $1 AND user_id = $2", [id, me.id])).rowCount) return fail("Not found.", 404);
  if (typeof b.available === "boolean") await pool.query("UPDATE catalog_items SET available = $3 WHERE id = $1 AND user_id = $2", [id, me.id, b.available]);
  if (typeof b.name === "string" && b.name.trim()) await pool.query("UPDATE catalog_items SET name = $3 WHERE id = $1 AND user_id = $2", [id, me.id, b.name.trim().slice(0, 80)]);
  if (typeof b.description === "string") await pool.query("UPDATE catalog_items SET description = $3 WHERE id = $1 AND user_id = $2", [id, me.id, b.description.trim().slice(0, 400)]);
  if (b.price !== undefined) {
    const n = b.price === null || b.price === "" ? null : Number(b.price);
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > 1e9)) return fail("Enter a valid price.");
    await pool.query("UPDATE catalog_items SET price_minor = $3 WHERE id = $1 AND user_id = $2", [id, me.id, n === null ? null : Math.round(n * 100)]);
  }
  return json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/business/catalog/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const r = await pool.query("DELETE FROM catalog_items WHERE id = $1 AND user_id = $2 RETURNING photo_mime", [id, me.id]);
  if (!r.rowCount) return fail("Not found.", 404);
  if (r.rows[0].photo_mime) await unlink(path.join(DIR, id)).catch(() => {});
  return json({ ok: true });
}
