import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// A member's public business card and catalogue (null when they have no business profile).
export async function GET(req: Request, ctx: RouteContext<"/api/users/[id]/business">) {
  if (!(await getUser(req))) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const b = (await pool.query("SELECT * FROM business_profiles WHERE user_id = $1", [id])).rows[0];
  if (!b) return json({ business: null });
  const items = (await pool.query("SELECT * FROM catalog_items WHERE user_id = $1 ORDER BY available DESC, created_at DESC LIMIT 60", [id])).rows;
  return json({
    business: { name: b.name, category: b.category, description: b.description, address: b.address, hours: b.hours, website: b.website },
    items: items.map((r) => ({ id: r.id, name: r.name, description: r.description, price: r.price_minor === null ? null : Number(r.price_minor) / 100, currency: r.currency, photo: !!r.photo_mime, available: r.available })),
  });
}
