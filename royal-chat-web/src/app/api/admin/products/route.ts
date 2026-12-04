import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const { rows } = await pool.query("SELECT key, name, description, kind, price_ngn, period_days, enabled, available FROM products ORDER BY sort");
  return json({ products: rows.map((p) => ({ key: p.key, name: p.name, description: p.description, kind: p.kind, price: p.price_ngn, periodDays: p.period_days, enabled: p.enabled, available: p.available })) });
}

// Change a price (in naira) or switch a plan on or off. Plans whose feature isn't built yet can't be switched on.
export async function PUT(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const b = await readJson(req);
  const p = (await pool.query("SELECT key, available FROM products WHERE key = $1", [String(b?.key ?? "")])).rows[0];
  if (!p) return fail("Unknown plan.");
  const price = Number(b?.price);
  if (!Number.isInteger(price) || price < 0 || price > 10_000_000) return fail("Price must be a whole number of naira.");
  const enabled = b?.enabled !== false;
  if (!p.available && enabled) return fail("This feature isn't built yet, so it can't be sold.", 409);
  await pool.query("UPDATE products SET price_ngn = $2, enabled = $3, updated_at = now() WHERE key = $1", [p.key, price, enabled]);
  await audit(admin.id, "product-price", null, `${p.key}: ₦${price}, ${enabled ? "on" : "off"}`);
  return json({ ok: true });
}
