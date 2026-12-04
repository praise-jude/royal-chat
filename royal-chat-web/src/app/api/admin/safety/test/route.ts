import { fail, getAdmin, json, readJson } from "@/server/auth";
import { assess } from "@/server/moderation";

// Try a sentence against the live dictionary without saving anything: shows what the engine would do.
export async function POST(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const text = String((await readJson(req))?.text ?? "").slice(0, 500);
  const v = await assess(text);
  return json({ verdict: v });
}
