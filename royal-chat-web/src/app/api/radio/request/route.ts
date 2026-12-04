import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { request, trackById } from "@/server/radio";
import { UUID } from "@/server/conv";

// Choose a song from the library to play next on Royal Radio.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`radio-req:${me.id}`, 30)) return fail("Slow down a little.", 429);
  const id = String((await readJson(req))?.trackId ?? "");
  if (!UUID.test(id) || !(await trackById(id))) return fail("Song not found.", 404);
  const refused = request(id, me.id, me.displayName);
  if (refused) return fail(refused, 409);
  return json({ ok: true });
}
