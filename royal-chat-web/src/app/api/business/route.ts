import { fail, getUser, json, readJson } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";
import { moderate } from "@/server/moderation";

const CATEGORIES = ["Retail & shopping", "Food & drink", "Fashion & beauty", "Services", "Health & wellness", "Education", "Technology", "Events & entertainment", "Real estate", "Transport & delivery", "Other"];

const view = (r: Record<string, unknown>) => ({ name: r.name, category: r.category, description: r.description, address: r.address, hours: r.hours, website: r.website });

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const r = (await pool.query("SELECT * FROM business_profiles WHERE user_id = $1", [me.id])).rows[0];
  return json({ business: r ? view(r) : null, categories: CATEGORIES });
}

// Create or update my business profile.
export async function PUT(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const ge = await gateError(me.id, "business");
  if (ge) return fail(ge, 403);
  const b = await readJson(req);
  const name = String(b?.name ?? "").trim();
  if (name.length < 2 || name.length > 80) return fail("Business name must be 2-80 characters.");
  const category = CATEGORIES.includes(String(b?.category)) ? String(b?.category) : "Other";
  let website = String(b?.website ?? "").trim().slice(0, 200);
  if (website && !/^https?:\/\//i.test(website)) website = "https://" + website;
  if (website) {
    try {
      new URL(website);
    } catch {
      return fail("That website address doesn't look right.");
    }
  }
  await pool.query(
    `INSERT INTO business_profiles (user_id, name, category, description, address, hours, website) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id) DO UPDATE SET name = $2, category = $3, description = $4, address = $5, hours = $6, website = $7`,
    [me.id, name, category, String(b?.description ?? "").trim().slice(0, 500), String(b?.address ?? "").trim().slice(0, 160), String(b?.hours ?? "").trim().slice(0, 120), website],
  );
  void moderate(me.id, "business", `${name}. ${String(b?.description ?? "")}`, { ref: `biz:${name.toLowerCase().slice(0, 40)}` });
  return json({ ok: true });
}

// Turn the business profile off (the catalogue is kept in case you switch it back on).
export async function DELETE(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  await pool.query("DELETE FROM business_profiles WHERE user_id = $1", [me.id]);
  return json({ ok: true });
}
