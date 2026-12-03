import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// Catalogue feed for the member dashboard: products and services from businesses, businesses you follow first.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim().toLowerCase().replace(/[\\%_]/g, "\\$&");
  const category = sp.get("category") ?? "";
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.description, c.price_minor, c.currency, (c.photo_mime IS NOT NULL) AS photo, c.available, c.created_at,
            b.name AS biz_name, b.category,
            u.id AS owner_id, u.username, u.display_name, u.avatar_v, u.verified,
            EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $1 AND f.followee_id = u.id) AS following
     FROM catalog_items c JOIN business_profiles b ON b.user_id = c.user_id JOIN users u ON u.id = c.user_id
     WHERE NOT u.suspended AND c.user_id <> $1
       AND NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.user_id = $1 AND k.blocked_id = u.id) OR (k.user_id = u.id AND k.blocked_id = $1))
       AND ($2 = '' OR lower(c.name) LIKE $3 OR lower(b.name) LIKE $3 OR lower(c.description) LIKE $3)
       AND ($4 = '' OR b.category = $4)
     ORDER BY c.available DESC, following DESC, c.created_at DESC LIMIT 60`,
    [me.id, q, `%${q}%`, category],
  );
  const cats = (await pool.query("SELECT DISTINCT b.category FROM business_profiles b JOIN catalog_items c ON c.user_id = b.user_id ORDER BY 1")).rows.map((r) => r.category as string);
  return json({
    categories: cats,
    items: rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      price: r.price_minor === null ? null : Number(r.price_minor) / 100,
      currency: r.currency,
      photo: r.photo,
      available: r.available,
      business: { name: r.biz_name, category: r.category },
      owner: { id: r.owner_id, username: r.username, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified },
      following: r.following,
    })),
  });
}
