import { audit, fail, getAdmin, json } from "@/server/auth";
import { endLive, getLive } from "@/server/lives";

// Stop a live that breaks the rules.
export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/lives/[id]">) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const { id } = await ctx.params;
  const l = getLive(id);
  if (!l) return fail("That live has already ended.", 404);
  endLive(id, "admin");
  await audit(admin.id, "end-live", l.host.id, l.title);
  return json({ ok: true });
}
