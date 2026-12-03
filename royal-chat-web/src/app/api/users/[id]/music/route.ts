import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { fail, getUser } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "music");

// Stream a member's profile song (with Range support so the player can seek).
export async function GET(req: Request, ctx: RouteContext<"/api/users/[id]/music">) {
  if (!(await getUser(req))) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const m = (await pool.query("SELECT mime FROM profile_music WHERE user_id = $1", [id])).rows[0];
  if (!m) return fail("Not found.", 404);
  const file = path.join(DIR, id);
  const size = await stat(file).then((s) => s.size).catch(() => -1);
  if (size < 0) return fail("Not found.", 404);
  const headers: Record<string, string> = { "content-type": m.mime, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, max-age=3600", "accept-ranges": "bytes" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { ...headers, "content-length": String(size) } });
}
