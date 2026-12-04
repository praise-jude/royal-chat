import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { businessLimits, entitlementsOf, storage } from "@/server/billing";
import { paymentsEnabled } from "@/server/paystack";

// Plans you can buy, what you have right now, your space and business limits.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const [products, mine, space, biz, orders] = await Promise.all([
    pool.query("SELECT key, name, description, kind, price_ngn, period_days, enabled, available FROM products ORDER BY sort"),
    entitlementsOf(me.id),
    storage(me.id),
    businessLimits(me.id),
    pool.query("SELECT o.reference, p.name, o.amount_ngn, o.status, o.created_at, o.meta FROM orders o JOIN products p ON p.key = o.product_key WHERE o.user_id = $1 ORDER BY o.created_at DESC LIMIT 10", [me.id]),
  ]);
  return json({
    paymentsEnabled: paymentsEnabled(),
    products: products.rows.map((p) => ({ key: p.key, name: p.name, description: p.description, kind: p.kind, price: p.price_ngn, periodDays: p.period_days, buyable: p.available && p.enabled && p.price_ngn > 0 })),
    mine: mine.map((e) => ({ key: e.product_key, until: e.expires_at })),
    storage: space,
    business: biz,
    orders: orders.rows.map((o) => ({ reference: o.reference, name: o.name, amount: o.amount_ngn, status: o.status, at: o.created_at, approved: !!o.meta?.approved })),
  });
}
