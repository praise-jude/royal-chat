import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { notifyUsers } from "@/server/notify";
import { refreshWords, restoreContent, type Source } from "@/server/moderation";

// Review a flag: mark it reviewed or dismissed, optionally sending the member a warning.
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/flags/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const id = Number((await ctx.params).id);
  const b = await readJson(req);
  const status = String(b?.status ?? "reviewed");
  if (!Number.isSafeInteger(id) || !["open", "reviewed", "dismissed"].includes(status)) return fail("Bad request.");
  const prev = (await pool.query("SELECT status, terms, source, ref, hidden FROM flags WHERE id = $1", [id])).rows[0];
  const r = await pool.query("UPDATE flags SET status = $2 WHERE id = $1 RETURNING user_id", [id, status]);
  if (!r.rowCount) return fail("Not found.", 404);
  // Teach the guard: "reviewed" means it really was abuse, "dismissed" means it was a false alarm (counted once per flag).
  // A false alarm brings hidden content back.
  if (prev?.hidden && status === "dismissed") {
    await restoreContent(prev.source as Source, prev.ref ?? undefined);
    await pool.query("UPDATE flags SET hidden = false WHERE id = $1", [id]);
  }
  if (prev && prev.status === "open" && (status === "reviewed" || status === "dismissed")) {
    await pool.query(
      `INSERT INTO guard_term_stats (term, confirmed, dismissed) SELECT unnest($1::text[]), $2, $3
       ON CONFLICT (term) DO UPDATE SET confirmed = guard_term_stats.confirmed + $2, dismissed = guard_term_stats.dismissed + $3`,
      [prev.terms, status === "reviewed" ? 1 : 0, status === "dismissed" ? 1 : 0],
    ).catch(() => {});
    refreshWords();
  }
  const uid = r.rows[0].user_id as string;
  if (b?.warn === true) {
    void notifyUsers([uid], "A reminder from Royal Chat", "Please keep Royal Chat respectful. Abusive language and threats break our rules and can lead to your account being suspended.", "", false).catch(() => {});
    await audit(admin.id, "warn", uid, `flag #${id}`);
  } else await audit(admin.id, `flag-${status}`, uid, `#${id}`);
  return json({ ok: true });
}
