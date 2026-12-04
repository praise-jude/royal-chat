import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// Decide a paid Verified Business request: { approve: true } adds the verified tick, { approve: false } rejects it (refund by hand in Paystack).
export async function POST(req: Request, ctx: RouteContext<"/api/admin/orders/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Order not found.", 404);
  const approve = (await readJson(req))?.approve === true;
  const o = (await pool.query("SELECT id, user_id FROM orders WHERE id = $1 AND status = 'paid' AND product_key = 'verified_business' AND NOT (meta ? 'approved')", [id])).rows[0];
  if (!o) return fail("Nothing to decide for that order.", 404);
  await pool.query("UPDATE orders SET meta = meta || jsonb_build_object('approved', $2::boolean, 'by', $3::text) WHERE id = $1", [id, approve, admin.username]);
  if (approve) await pool.query("UPDATE users SET verified = true WHERE id = $1", [o.user_id]);
  await audit(admin.id, approve ? "verify-business" : "reject-business", o.user_id, id);
  return json({ ok: true });
}
