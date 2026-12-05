import { randomUUID } from "node:crypto";
import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { cleanEmojis, cleanName } from "@/server/liveassets";

// Create a reaction pack: a name and up to 12 emoji that hosts can choose for their live's reaction bar.
export async function POST(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const b = await readJson(req);
  const name = cleanName(String(b?.name ?? ""));
  const emojis = cleanEmojis(String(b?.emojis ?? ""));
  if (!name) return fail("Give the pack a name.");
  if (!emojis) return fail("Add at least one emoji.");
  const id = randomUUID();
  await pool.query("INSERT INTO live_packs (id, name, emojis, created_by) VALUES ($1, $2, $3, $4)", [id, name.slice(0, 40), emojis.join(" "), admin.id]);
  await audit(admin.id, "live-pack-add", null, name);
  return json({ id }, 201);
}
