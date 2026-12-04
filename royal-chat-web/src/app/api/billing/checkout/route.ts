import { randomUUID } from "node:crypto";
import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { initTransaction, paymentsEnabled } from "@/server/paystack";

// Start a payment: creates a pending order and returns Paystack's secure payment page address.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`checkout:${me.id}`, 20)) return fail("Too many attempts. Try again in a few minutes.", 429);
  if (!paymentsEnabled()) return fail("Online payments aren't switched on yet. Please check back soon.", 503);
  const b = await readJson(req);
  const p = (await pool.query("SELECT key, name, price_ngn FROM products WHERE key = $1 AND enabled AND available AND price_ngn > 0", [String(b?.product ?? "")])).rows[0];
  if (!p) return fail("That plan isn't available.", 404);
  const stored = (await pool.query("SELECT email FROM users WHERE id = $1", [me.id])).rows[0]?.email as string | null;
  const email = (stored ?? String(b?.email ?? "").trim().toLowerCase());
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return fail("Enter an email address for your receipt.", 422);
  const reference = `rc_${randomUUID().replace(/-/g, "")}`;
  await pool.query("INSERT INTO orders (user_id, product_key, amount_ngn, reference, email) VALUES ($1, $2, $3, $4, $5)", [me.id, p.key, p.price_ngn, reference, email]);
  try {
    const base = process.env.APP_URL ?? "https://royalchat.royalmancloud.com";
    const url = await initTransaction({ reference, email, amountKobo: p.price_ngn * 100, callbackUrl: `${base}/settings?paid=${reference}`, metadata: { product: p.key, user: me.id } });
    return json({ url, reference });
  } catch {
    await pool.query("UPDATE orders SET status = 'failed' WHERE reference = $1", [reference]);
    return fail("Couldn't reach the payment provider. Try again in a moment.", 502);
  }
}
