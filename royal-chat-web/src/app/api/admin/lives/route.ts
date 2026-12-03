import { fail, getAdmin, json } from "@/server/auth";
import { activeLives } from "@/server/lives";

export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  return json({ lives: activeLives().map((l) => ({ id: l.id, title: l.title, host: l.host, viewers: l.viewers.size, startedAt: l.startedAt, coins: l.coins })) });
}
