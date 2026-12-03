import { audit, fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// Sign a member out of every device.
export async function POST(req: Request, ctx: RouteContext<"/api/admin/users/[id]/signout">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  await pool.query("DELETE FROM sessions WHERE user_id = $1", [id]);
  await audit(admin.id, "force-signout", id);
  return json({ ok: true });
}
