import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { notifyUsers } from "@/server/notify";

// Review a flag: mark it reviewed or dismissed, optionally sending the member a warning.
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/flags/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const id = Number((await ctx.params).id);
  const b = await readJson(req);
  const status = String(b?.status ?? "reviewed");
  if (!Number.isSafeInteger(id) || !["open", "reviewed", "dismissed"].includes(status)) return fail("Bad request.");
  const r = await pool.query("UPDATE flags SET status = $2 WHERE id = $1 RETURNING user_id", [id, status]);
  if (!r.rowCount) return fail("Not found.", 404);
  const uid = r.rows[0].user_id as string;
  if (b?.warn === true) {
    void notifyUsers([uid], "A reminder from Royal Chat", "Please keep Royal Chat respectful. Abusive language and threats break our rules and can lead to your account being suspended.", "", false).catch(() => {});
    await audit(admin.id, "warn", uid, `flag #${id}`);
  } else await audit(admin.id, `flag-${status}`, uid, `#${id}`);
  return json({ ok: true });
}
