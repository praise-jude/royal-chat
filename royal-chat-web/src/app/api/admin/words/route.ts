import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { refreshWords } from "@/server/moderation";

// Words the admins added to the abuse list (the built-in list is always on).
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const { rows } = await pool.query("SELECT word FROM banned_words ORDER BY word");
  return json({ words: rows.map((r) => r.word as string) });
}

export async function POST(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const word = String((await readJson(req))?.word ?? "").trim().toLowerCase();
  if (!/^[a-z0-9 ]{2,30}$/.test(word)) return fail("Use 2-30 letters or numbers.");
  await pool.query("INSERT INTO banned_words (word, added_by) VALUES ($1, $2) ON CONFLICT DO NOTHING", [word, admin.id]);
  refreshWords();
  await audit(admin.id, "word-add", null, word);
  return json({ ok: true }, 201);
}

export async function DELETE(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const word = String(new URL(req.url).searchParams.get("word") ?? "").trim().toLowerCase();
  await pool.query("DELETE FROM banned_words WHERE word = $1", [word]);
  refreshWords();
  await audit(admin.id, "word-remove", null, word);
  return json({ ok: true });
}
