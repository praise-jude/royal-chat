import { audit, fail, getAdmin, json } from "@/server/auth";
import { skip } from "@/server/radio";

// Admins can skip the current song.
export async function POST(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  skip();
  await audit(admin.id, "radio-skip", null);
  return json({ ok: true });
}
