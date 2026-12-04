import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { refreshWords } from "@/server/moderation";
import { isTooCommon } from "@/lib/guardEngine";

const LANGS = ["any", "en", "pcm", "yo", "ha", "ig", "fr", "es", "ar", "zh", "de", "pt"];
const CATS = ["profanity", "insult", "sexual", "hate", "threat", "selfharm", "scam"];
const ACTIONS = ["warn", "flag", "hide", "escalate"];

// The dictionary, with filters: ?q=text&language=yo&category=insult&active=1
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 60);
  const language = u.searchParams.get("language") ?? "";
  const category = u.searchParams.get("category") ?? "";
  const active = u.searchParams.get("active") ?? "";
  const { rows } = await pool.query(
    `SELECT id, word, phrase, language, category, severity, action, is_active, created_at FROM blocked_words
     WHERE ($1 = '' OR word ILIKE '%' || $1 || '%') AND ($2 = '' OR language = $2) AND ($3 = '' OR category = $3) AND ($4 = '' OR is_active = ($4 = '1'))
     ORDER BY language, category, word LIMIT 400`,
    [q.replace(/[%_\\]/g, ""), language, category, active],
  );
  const total = (await pool.query("SELECT count(*)::int AS n, count(*) FILTER (WHERE is_active)::int AS on FROM blocked_words")).rows[0];
  return json({
    words: rows.map((r) => ({ id: Number(r.id), word: r.word, phrase: r.phrase, language: r.language, category: r.category, severity: r.severity, action: r.action, active: r.is_active })),
    total: total.n,
    active: total.on,
  });
}

// Add words. Paste many at once: separated by commas, new lines or ; (spaces are kept, so "shut up" is one phrase).
export async function POST(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const b = await readJson(req);
  const language = LANGS.includes(String(b?.language)) ? String(b?.language) : "any";
  const category = CATS.includes(String(b?.category)) ? String(b?.category) : "insult";
  const severity = Math.min(3, Math.max(1, Math.floor(Number(b?.severity)) || 2));
  const action = ACTIONS.includes(String(b?.action)) ? String(b?.action) : "flag";
  const raw = String(b?.text ?? b?.word ?? "").toLowerCase().slice(0, 50_000);
  const words = [
    ...new Set(
      raw
        .split(/[,;\n]+/)
        .map((w) => w.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim())
        .filter((w) => w.length >= 2 && w.length <= 60),
    ),
  ].slice(0, 500);
  const tooCommon = words.filter(isTooCommon);
  if (tooCommon.length && tooCommon.length === words.length) return fail(`${tooCommon.map((w) => `"${w}"`).join(", ")} ${tooCommon.length === 1 ? "is" : "are"} too common to block on its own. Add the whole phrase instead, for example "you will die".`);
  words.splice(0, words.length, ...words.filter((w) => !isTooCommon(w)));
  if (!words.length) return fail("Type or paste at least one word or phrase (letters and numbers; separate several with commas or new lines).");
  const r = await pool.query(
    "INSERT INTO blocked_words (word, phrase, language, category, severity, action, added_by) SELECT w, position(' ' in w) > 0, $2, $3, $4, $5, $6 FROM unnest($1::text[]) AS w ON CONFLICT DO NOTHING",
    [words, language, category, severity, action, admin.id],
  );
  refreshWords();
  await audit(admin.id, "dictionary-add", null, `${r.rowCount} entries (${language}, ${category})`);
  return json({ ok: true, added: r.rowCount, total: words.length }, 201);
}
