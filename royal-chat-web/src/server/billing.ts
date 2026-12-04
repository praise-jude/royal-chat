import { pool } from "@/server/db";
import { verifyTransaction } from "@/server/paystack";

export const FREE_STORAGE_BYTES = 1024 ** 3; // 1 GB for everyone

/** Active (not expired) entitlement rows for a member. */
export async function entitlementsOf(userId: string) {
  const { rows } = await pool.query("SELECT product_key, qty, expires_at FROM entitlements WHERE user_id = $1 AND (expires_at IS NULL OR expires_at > now())", [userId]);
  return rows as { product_key: string; qty: string; expires_at: string | null }[];
}
export async function hasEntitlement(userId: string, key: string): Promise<boolean> {
  return !!(await pool.query("SELECT 1 FROM entitlements WHERE user_id = $1 AND product_key = $2 AND (expires_at IS NULL OR expires_at > now()) LIMIT 1", [userId, key])).rowCount;
}

export async function businessLimits(userId: string) {
  const pro = await hasEntitlement(userId, "business_pro");
  return pro ? { items: 500, replies: 100, pro } : { items: 10, replies: 5, pro };
}

export async function storage(userId: string) {
  const [used, extra] = await Promise.all([
    pool.query("SELECT COALESCE(sum(size), 0)::bigint AS n FROM attachments WHERE uploader_id = $1", [userId]),
    pool.query("SELECT COALESCE(sum(qty), 0)::bigint AS n FROM entitlements WHERE user_id = $1 AND product_key LIKE 'storage_%' AND (expires_at IS NULL OR expires_at > now())", [userId]),
  ]);
  return { used: Number(used.rows[0].n), quota: FREE_STORAGE_BYTES + Number(extra.rows[0].n) };
}

/**
 * Confirm a payment with Paystack and give the member what they bought. Safe to call many times for the same
 * reference (webhook + return page): the order is flipped from pending to paid exactly once.
 */
export async function settleOrder(reference: string): Promise<"paid" | "pending" | "failed" | "unknown"> {
  const order = (await pool.query("SELECT * FROM orders WHERE reference = $1", [reference])).rows[0];
  if (!order) return "unknown";
  if (order.status === "paid") return "paid";
  const tx = await verifyTransaction(reference);
  if (tx.status !== "success") return tx.status === "failed" || tx.status === "abandoned" ? "failed" : "pending";
  if (tx.currency !== "NGN" || tx.amount < order.amount_ngn * 100) {
    await pool.query("UPDATE orders SET status = 'failed', meta = meta || jsonb_build_object('reason', 'amount mismatch') WHERE id = $1 AND status = 'pending'", [order.id]);
    return "failed";
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const won = (await client.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1 AND status = 'pending' RETURNING id", [order.id])).rowCount;
    if (won) {
      const p = (await client.query("SELECT key, kind, period_days, qty FROM products WHERE key = $1", [order.product_key])).rows[0];
      if (p.key.startsWith("premium_")) {
        await client.query("UPDATE users SET premium_until = GREATEST(now(), COALESCE(premium_until, now())) + make_interval(days => $2) WHERE id = $1", [order.user_id, p.period_days]);
      }
      // Renewals stack: a new period starts when the current one ends.
      await client.query(
        `INSERT INTO entitlements (user_id, product_key, order_id, qty, expires_at)
         VALUES ($1, $2, $3, $4, CASE WHEN $5::int IS NULL THEN NULL ELSE
           GREATEST(now(), COALESCE((SELECT max(expires_at) FROM entitlements WHERE user_id = $1 AND product_key = $2), now())) + make_interval(days => $5::int) END)`,
        [order.user_id, p.key, order.id, p.qty, p.period_days],
      );
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  return "paid";
}
