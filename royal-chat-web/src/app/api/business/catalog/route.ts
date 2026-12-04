import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { businessLimits } from "@/server/billing";
import { moderate } from "@/server/moderation";

const CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"];
const itemView = (r: Record<string, unknown>) => ({ id: r.id, name: r.name, description: r.description, price: r.price_minor === null ? null : Number(r.price_minor) / 100, currency: r.currency, photo: !!r.photo_mime, available: r.available });

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query("SELECT * FROM catalog_items WHERE user_id = $1 ORDER BY created_at DESC", [me.id]);
  return json({ items: rows.map(itemView) });
}

// Add a product or service to my catalogue (picture is added separately).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (!(await pool.query("SELECT 1 FROM business_profiles WHERE user_id = $1", [me.id])).rowCount) return fail("Set up your business profile first.", 409);
  const n = (await pool.query("SELECT count(*)::int AS n FROM catalog_items WHERE user_id = $1", [me.id])).rows[0].n;
  const lim = await businessLimits(me.id);
  if (n >= lim.items) return fail(lim.pro ? `A catalogue can hold up to ${lim.items} items.` : `Free accounts can list ${lim.items} items. Royal Business Pro (Settings → Plans & billing) raises this to 500.`, 409);
  const b = await readJson(req);
  const name = String(b?.name ?? "").trim();
  if (!name || name.length > 80) return fail("Give the item a name (up to 80 characters).");
  const priceNum = b?.price === "" || b?.price === null || b?.price === undefined ? null : Number(b.price);
  if (priceNum !== null && (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 1e9)) return fail("Enter a valid price.");
  const currency = CURRENCIES.includes(String(b?.currency)) ? String(b?.currency) : "NGN";
  const r = await pool.query("INSERT INTO catalog_items (user_id, name, description, price_minor, currency) VALUES ($1, $2, $3, $4, $5) RETURNING *", [me.id, name, String(b?.description ?? "").trim().slice(0, 400), priceNum === null ? null : Math.round(priceNum * 100), currency]);
  void moderate(me.id, "business", `${name}. ${String(b?.description ?? "")}`, { ref: `item:${r.rows[0].id}` });
  return json({ item: itemView(r.rows[0]) }, 201);
}
