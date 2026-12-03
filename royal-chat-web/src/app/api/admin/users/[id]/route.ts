import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// Change a member: verified tick, suspend, admin role, or give/take coins.
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const b = await readJson(req);
  if (!b) return fail("Send JSON.");
  const target = (await pool.query("SELECT username FROM users WHERE id = $1", [id])).rows[0];
  if (!target) return fail("Not found.", 404);
  const self = id === admin.id;

  if (typeof b.verified === "boolean") {
    await pool.query("UPDATE users SET verified = $2 WHERE id = $1", [id, b.verified]);
    await audit(admin.id, b.verified ? "verify" : "unverify", id, target.username);
  }
  if (typeof b.suspended === "boolean") {
    if (self) return fail("You can't suspend yourself.");
    await pool.query("UPDATE users SET suspended = $2 WHERE id = $1", [id, b.suspended]);
    if (b.suspended) await pool.query("DELETE FROM sessions WHERE user_id = $1", [id]);
    await audit(admin.id, b.suspended ? "suspend" : "unsuspend", id, target.username);
  }
  if (typeof b.isAdmin === "boolean") {
    if (self && !b.isAdmin) return fail("You can't remove your own admin access.");
    await pool.query("UPDATE users SET is_admin = $2 WHERE id = $1", [id, b.isAdmin]);
    await audit(admin.id, b.isAdmin ? "make-admin" : "remove-admin", id, target.username);
  }
  if (b.coins !== undefined) {
    const n = Math.trunc(Number(b.coins));
    if (!Number.isFinite(n) || n === 0 || Math.abs(n) > 100000) return fail("Enter a number of coins between -100000 and 100000.");
    await pool.query("INSERT INTO wallets (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [id]);
    const r = await pool.query("UPDATE wallets SET coins = GREATEST(0, coins + $2) WHERE user_id = $1 RETURNING coins", [id, n]);
    await audit(admin.id, "coins", id, `${n > 0 ? "+" : ""}${n} → ${r.rows[0].coins}`);
  }
  return json({ ok: true });
}

// Delete a member and everything they own. This cannot be undone.
export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  if (id === admin.id) return fail("You can't delete your own account here.");
  const t = (await pool.query("SELECT username FROM users WHERE id = $1", [id])).rows[0];
  if (!t) return fail("Not found.", 404);
  await pool.query("DELETE FROM users WHERE id = $1", [id]);
  await audit(admin.id, "delete-user", null, t.username);
  return json({ ok: true });
}
