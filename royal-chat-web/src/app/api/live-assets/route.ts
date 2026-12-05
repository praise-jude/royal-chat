import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// What everyone can use in a live: the approved backgrounds, sound effects and reaction packs (switched-off ones are hidden).
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const [a, p] = await Promise.all([
    pool.query("SELECT id, kind, name, slug, category FROM live_assets WHERE active ORDER BY (slug IS NULL), name"),
    pool.query("SELECT id, name, emojis FROM live_packs WHERE active ORDER BY created_at"),
  ]);
  return json({
    backgrounds: a.rows.filter((r) => r.kind === "background").map((r) => ({ id: r.id as string, name: r.name as string })),
    sounds: a.rows.filter((r) => r.kind === "sound").map((r) => ({ id: r.id as string, slug: (r.slug as string | null) ?? null, name: r.name as string, category: r.category as string })),
    packs: p.rows.map((r) => ({ id: r.id as string, name: r.name as string, emojis: String(r.emojis).split(" ") })),
  });
}
