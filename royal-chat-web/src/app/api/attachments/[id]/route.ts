import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { fail, getUser } from "@/server/auth";
import { lockedResponse } from "@/server/chatlock";
import { pool } from "@/server/db";
import { UUID, membership } from "@/server/conv";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");

// Only safe raster / media types are shown inline. Everything else is forced to download as opaque bytes,
// so an uploaded HTML or SVG file can never run script on our origin.
const INLINE = /^(image\/(jpeg|png|gif|webp)|audio\/(mpeg|mp4|aac|ogg|webm|wav|x-m4a|m4a|3gpp)|video\/(mp4|webm|quicktime))$/;

// Download an attachment — only members of its conversation can fetch it (cookie or Bearer token).
export async function GET(req: Request, ctx: RouteContext<"/api/attachments/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const a = (await pool.query("SELECT conversation_id, name, mime FROM attachments WHERE id = $1", [id])).rows[0];
  if (!a || !(await membership(a.conversation_id, me.id))) return fail("Not found.", 404);
  {
    const lk = await lockedResponse(req, a.conversation_id, me.id);
    if (lk) return lk;
  }
  // View-once pictures: only the receiver, and only until a minute after they first open it.
  const vo = (await pool.query("SELECT id, sender_id, view_once_opened_at FROM messages WHERE attachment_id = $1 AND view_once", [id])).rows[0];
  if (vo) {
    if (vo.sender_id === me.id) return fail("This picture can only be opened once, by the receiver.", 403);
    if (vo.view_once_opened_at && Date.now() - new Date(vo.view_once_opened_at).getTime() > 60_000) return fail("This picture has already been viewed.", 410);
    if (!vo.view_once_opened_at && !req.headers.get("range")) await pool.query("UPDATE messages SET view_once_opened_at = now() WHERE id = $1 AND view_once_opened_at IS NULL", [vo.id]);
  }

  const file = path.join(UPLOAD_DIR, id);
  const size = await stat(file).then((s) => s.size).catch(() => -1);
  if (size < 0) return fail("Not found.", 404);

  const inline = INLINE.test(a.mime);
  const headers: Record<string, string> = {
    "content-type": inline ? a.mime : "application/octet-stream",
    "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(a.name)}`,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "cache-control": vo ? "no-store" : "private, max-age=86400",
    "accept-ranges": "bytes",
  };

  // Range support so audio / video can seek (Safari requires it).
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { ...headers, "content-length": String(size) } });
}
