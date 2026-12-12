import { fail, getUser, json } from "@/server/auth";
import { ringingFor } from "@/server/groupcalls";

// Conference and group calls that should be ringing for me right now.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  return json({ calls: ringingFor(me.id).map((r) => ({ id: r.id, title: r.title, by: r.by, video: r.video, count: r.parts.size })) });
}
