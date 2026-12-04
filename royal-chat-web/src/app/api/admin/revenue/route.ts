import { fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";

// Money in: totals per plan, the last 30 days, recent paid orders, and verification requests waiting for a decision.
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const [byProduct, totals, recent, pending] = await Promise.all([
    pool.query("SELECT p.name, count(*)::int AS orders, COALESCE(sum(o.amount_ngn), 0)::bigint AS naira FROM orders o JOIN products p ON p.key = o.product_key WHERE o.status = 'paid' GROUP BY p.name ORDER BY naira DESC"),
    pool.query("SELECT COALESCE(sum(amount_ngn) FILTER (WHERE status = 'paid'), 0)::bigint AS all_time, COALESCE(sum(amount_ngn) FILTER (WHERE status = 'paid' AND paid_at > now() - interval '30 days'), 0)::bigint AS last30, count(*) FILTER (WHERE status = 'pending')::int AS pending, count(*) FILTER (WHERE status = 'failed')::int AS failed FROM orders"),
    pool.query("SELECT o.id, o.reference, o.amount_ngn, o.paid_at, p.name AS product, u.username, u.display_name FROM orders o JOIN products p ON p.key = o.product_key JOIN users u ON u.id = o.user_id WHERE o.status = 'paid' ORDER BY o.paid_at DESC LIMIT 30"),
    pool.query("SELECT o.id, o.paid_at, u.id AS user_id, u.username, u.display_name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.status = 'paid' AND o.product_key = 'verified_business' AND NOT (o.meta ? 'approved') ORDER BY o.paid_at"),
  ]);
  return json({
    totals: { allTime: Number(totals.rows[0].all_time), last30: Number(totals.rows[0].last30), pending: totals.rows[0].pending, failed: totals.rows[0].failed },
    byProduct: byProduct.rows.map((r) => ({ name: r.name, orders: r.orders, naira: Number(r.naira) })),
    recent: recent.rows.map((r) => ({ id: r.id, reference: r.reference, naira: r.amount_ngn, at: r.paid_at, product: r.product, user: `${r.display_name} (@${r.username})` })),
    verifications: pending.rows.map((r) => ({ orderId: r.id, userId: r.user_id, user: `${r.display_name} (@${r.username})`, at: r.paid_at })),
  });
}
