import { readFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser } from "@/server/auth";
import { pool } from "@/server/db";
import { POST_PHOTOS, canSeePost, postId } from "@/server/posts";

export async function GET(req: Request, ctx: RouteContext<"/api/posts/[id]/photo">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = postId((await ctx.params).id);
  if (!id) return fail("Not found.", 404);
  const p = (await pool.query(`SELECT p.photo_mime FROM posts p WHERE p.id = $2 AND p.photo_mime IS NOT NULL AND ${canSeePost("p")}`, [me.id, id])).rows[0];
  if (!p) return fail("Not found.", 404);
  try {
    return new Response(await readFile(path.join(POST_PHOTOS, String(id))), { headers: { "content-type": p.photo_mime, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, max-age=3600" } });
  } catch {
    return fail("Not found.", 404);
  }
}
