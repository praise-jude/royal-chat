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
  const b = await readJson(req);
  // Paste a whole list: words are separated by spaces, commas or new lines. Put "two words" in quotes to keep a phrase together.
  const raw = String(b?.text ?? b?.word ?? "").toLowerCase().slice(0, 50_000);
  const parts: string[] = [];
  for (const m of raw.matchAll(/"([^"]{2,40})"|([^\s,;"]+)/g)) parts.push((m[1] ?? m[2]).replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim());
  const words = [...new Set(parts.filter((w) => w.length >= 2 && w.length <= 40))].slice(0, 500);
  if (!words.length) return fail("Type or paste at least one word (letters and numbers).");
  const r = await pool.query("INSERT INTO banned_words (word, added_by) SELECT unnest($1::text[]), $2 ON CONFLICT DO NOTHING", [words, admin.id]);
  refreshWords();
  await audit(admin.id, "word-add", null, `${r.rowCount} words`);
  return json({ ok: true, added: r.rowCount, total: words.length }, 201);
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
