import { readFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "gallery");

// Profile pictures can be seen by anyone signed in.
export async function GET(req: Request, ctx: RouteContext<"/api/gallery/[id]">) {
  if (!(await getUser(req))) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const p = (await pool.query("SELECT mime FROM profile_photos WHERE id = $1", [id])).rows[0];
  if (!p) return fail("Not found.", 404);
  try {
    return new Response(await readFile(path.join(DIR, id)), {
      headers: { "content-type": p.mime, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return fail("Not found.", 404);
  }
}
