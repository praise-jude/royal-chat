import { readFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "catalog");

// Catalogue pictures can be seen by anyone signed in.
export async function GET(req: Request, ctx: RouteContext<"/api/catalog/[id]/photo">) {
  if (!(await getUser(req))) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const r = (await pool.query("SELECT photo_mime FROM catalog_items WHERE id = $1 AND photo_mime IS NOT NULL", [id])).rows[0];
  if (!r) return fail("Not found.", 404);
  try {
    return new Response(await readFile(path.join(DIR, id)), { headers: { "content-type": r.photo_mime, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, max-age=3600" } });
  } catch {
    return fail("Not found.", 404);
  }
}
