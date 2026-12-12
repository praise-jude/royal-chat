import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { fail, getUser } from "@/server/auth";
import { pool } from "@/server/db";
import { POST_PHOTOS, canSeePost, postId } from "@/server/posts";

// A post's picture or video. Byte ranges are honoured, so a video can start at once and be skipped through.
export async function GET(req: Request, ctx: RouteContext<"/api/posts/[id]/photo">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const id = postId((await ctx.params).id);
  if (!id) return fail("Not found.", 404);
  const p = (await pool.query(`SELECT p.photo_mime FROM posts p WHERE p.id = $2 AND p.photo_mime IS NOT NULL AND ${canSeePost("p")}`, [me.id, id])).rows[0];
  if (!p) return fail("Not found.", 404);
  const file = path.join(POST_PHOTOS, String(id));
  const info = await stat(file).catch(() => null);
  if (!info) return fail("Not found.", 404);

  const headers: Record<string, string> = {
    // Browsers play an iPhone's MOV more readily when it is called MP4.
    "content-type": p.photo_mime === "video/quicktime" ? "video/mp4" : p.photo_mime,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "cache-control": "private, max-age=3600",
    "accept-ranges": "bytes",
  };
  let start = 0;
  let end = info.size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else start = Math.max(0, info.size - Number(range[2]));
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${info.size}` } });
    headers["content-range"] = `bytes ${start}-${end}/${info.size}`;
  }
  headers["content-length"] = String(end - start + 1);
  return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, { status: headers["content-range"] ? 206 : 200, headers });
}
