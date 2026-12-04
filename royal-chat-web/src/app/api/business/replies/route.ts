import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { businessLimits } from "@/server/billing";

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query("SELECT id, shortcut, text FROM quick_replies WHERE user_id = $1 ORDER BY shortcut", [me.id]);
  return json({ replies: rows.map((r) => ({ id: Number(r.id), shortcut: r.shortcut, text: r.text })) });
}

// Save a quick reply. In any chat, type / and its shortcut to use it.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  const shortcut = String(b?.shortcut ?? "").trim().toLowerCase().replace(/^\//, "");
  const text = String(b?.text ?? "").trim();
  if (!/^[a-z0-9_]{1,20}$/.test(shortcut)) return fail("Shortcut: 1-20 letters, numbers or underscores.");
  if (!text || text.length > 1000) return fail("Write the message (up to 1000 characters).");
  const n = (await pool.query("SELECT count(*)::int AS n FROM quick_replies WHERE user_id = $1", [me.id])).rows[0].n;
  const lim = await businessLimits(me.id);
  if (n >= lim.replies) return fail(lim.pro ? `You can save up to ${lim.replies} quick replies.` : `Free accounts can save ${lim.replies} quick replies. Royal Business Pro (Settings → Plans & billing) raises this to 100.`, 409);
  const r = await pool.query("INSERT INTO quick_replies (user_id, shortcut, text) VALUES ($1, $2, $3) ON CONFLICT (user_id, shortcut) DO UPDATE SET text = $3 RETURNING id", [me.id, shortcut, text]);
  return json({ id: Number(r.rows[0].id) }, 201);
}
