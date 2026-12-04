import { createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { lockedResponse } from "@/server/chatlock";
import { fail, getUser, json, tooMany } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";
import { storage } from "@/server/billing";
import { membership } from "@/server/conv";

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");
const MAX_BYTES = 25 * 1024 * 1024;

// Upload one file (the raw request body). Headers: Content-Type = the file's type, X-Filename = URL-encoded name,
// X-Duration-Ms = length of a voice note. The custom header also acts as a CSRF guard (browsers preflight it).
// The client then sends a message that references the returned attachment id.
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/attachments">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);
  {
    const lk = await lockedResponse(req, id, me.id);
    if (lk) return lk;
  }
  if (tooMany(`upload:${me.id}`, 60)) return fail("Too many uploads. Try again in a few minutes.", 429);

  const rawName = req.headers.get("x-filename");
  if (!rawName || !req.body) return fail("Missing file.");
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return fail("Files can be up to 25 MB.", 413);
  {
    const sp = await storage(me.id);
    if (sp.used + declared > sp.quota) return fail("Your cloud storage is full. Free some space or get more in Settings → Plans & billing.", 413);
  }

  let name = "file";
  try {
    name = decodeURIComponent(rawName).replace(/[\\/\0\r\n]/g, "_").slice(0, 120) || "file";
  } catch {}
  const typeHeader = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const mime = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(typeHeader) && typeHeader.length <= 100 ? typeHeader : "application/octet-stream";
  if (mime.startsWith("audio/") && req.headers.get("x-duration-ms")) {
    const ge = await gateError(me.id, "voice_notes");
    if (ge) return fail(ge, 403);
  }
  const dur = Number(req.headers.get("x-duration-ms") ?? "");
  const durationMs = Number.isFinite(dur) && dur > 0 && dur < 3_600_000 ? Math.round(dur) : null;

  const fileId = randomUUID();
  await mkdir(UPLOAD_DIR, { recursive: true });
  const dest = path.join(UPLOAD_DIR, fileId);
  let size = 0;
  const limiter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) controller.error(new Error("too large"));
      else controller.enqueue(chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(req.body.pipeThrough(limiter) as never), createWriteStream(dest, { mode: 0o600 }));
  } catch {
    await unlink(dest).catch(() => {});
    return fail(size > MAX_BYTES ? "Files can be up to 25 MB." : "Upload failed.", size > MAX_BYTES ? 413 : 400);
  }
  if (size === 0) {
    await unlink(dest).catch(() => {});
    return fail("That file is empty.");
  }
  await pool.query(
    "INSERT INTO attachments (id, conversation_id, uploader_id, name, mime, size, duration_ms) VALUES ($1, $2, $3, $4, $5, $6, $7)",
    [fileId, id, me.id, name, mime, size, durationMs],
  );
  return json({ attachment: { id: fileId, name, mime, size, durationMs } }, 201);
}
