import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { refreshWords } from "@/server/moderation";
import { isTooCommon } from "@/lib/guardEngine";

const LANGS = ["any", "en", "pcm", "yo", "ha", "ig", "fr", "es", "ar", "zh", "de", "pt"];
const CATS = ["profanity", "insult", "sexual", "hate", "threat", "selfharm", "scam"];
const ACTIONS = ["warn", "flag", "hide", "escalate"];

// Edit an entry, or switch it on or off: { word?, language?, category?, severity?, action?, active? }
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/safety/words/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const id = Number((await ctx.params).id);
  const b = await readJson(req);
  if (!Number.isSafeInteger(id) || !b) return fail("Bad request.");
  const sets: string[] = [];
  const vals: unknown[] = [id];
  const set = (col: string, v: unknown) => {
    vals.push(v);
    sets.push(`${col} = $${vals.length}`);
  };
  if (typeof b.word === "string") {
    const w = b.word.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
    if (w.length < 2 || w.length > 60) return fail("Use 2-60 letters or numbers.");
    if (isTooCommon(w)) return fail("That word is too common to block on its own. Use a phrase instead.");
    set("word", w);
    set("phrase", w.includes(" "));
  }
  if (LANGS.includes(String(b.language))) set("language", String(b.language));
  if (CATS.includes(String(b.category))) set("category", String(b.category));
  if (b.severity !== undefined) set("severity", Math.min(3, Math.max(1, Math.floor(Number(b.severity)) || 2)));
  if (ACTIONS.includes(String(b.action))) set("action", String(b.action));
  if (typeof b.active === "boolean") set("is_active", b.active);
  if (!sets.length) return fail("Nothing to change.");
  try {
    const r = await pool.query(`UPDATE blocked_words SET ${sets.join(", ")} WHERE id = $1 RETURNING word`, vals);
    if (!r.rowCount) return fail("Not found.", 404);
    refreshWords();
    await audit(admin.id, "dictionary-edit", null, `${r.rows[0].word}: ${Object.keys(b).join(", ")}`);
    return json({ ok: true });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return fail("That word is already in the dictionary.", 409);
    throw e;
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/safety/words/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const id = Number((await ctx.params).id);
  const r = await pool.query("DELETE FROM blocked_words WHERE id = $1 RETURNING word", [id]);
  refreshWords();
  if (r.rowCount) await audit(admin.id, "dictionary-remove", null, r.rows[0].word);
  return json({ ok: true });
}
