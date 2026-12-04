import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { lockedResponse } from "@/server/chatlock";
import { pool } from "@/server/db";
import { storage } from "@/server/billing";
import { membership } from "@/server/conv";

const LARGE_MAX = 200 * 1024 * 1024;
const CHUNK = 4 * 1024 * 1024;

// Start a resumable upload for a big file: { name, mime, size, durationMs }. Then PUT chunks to /api/uploads/{uploadId}.
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/uploads">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);
  const lk = await lockedResponse(req, id, me.id);
  if (lk) return lk;
  if (tooMany(`bigup:${me.id}`, 30)) return fail("Too many uploads. Try again in a few minutes.", 429);
  const b = await readJson(req);
  const size = Number(b?.size);
  if (!Number.isSafeInteger(size) || size <= 0) return fail("Missing file size.");
  if (size > LARGE_MAX) return fail("Files can be up to 200 MB.", 413);
  {
    const sp = await storage(me.id);
    if (sp.used + size > sp.quota) return fail("Your cloud storage is full. Free some space or get more in Settings → Plans & billing.", 413);
  }
  const name = String(b?.name ?? "file").replace(/[\\/\0\r\n]/g, "_").slice(0, 120) || "file";
  const mime = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(String(b?.mime ?? "")) ? String(b?.mime).toLowerCase().slice(0, 100) : "application/octet-stream";
  const dur = Number(b?.durationMs);
  if ((await pool.query("SELECT count(*)::int AS n FROM upload_sessions WHERE user_id = $1 AND attachment_id IS NULL", [me.id])).rows[0].n >= 5) return fail("You have too many unfinished uploads. Finish or wait for them to expire.", 409);
  const r = await pool.query("INSERT INTO upload_sessions (user_id, conversation_id, name, mime, size, duration_ms) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id", [me.id, id, name, mime, size, Number.isFinite(dur) && dur > 0 && dur < 3_600_000 ? Math.round(dur) : null]);
  return json({ uploadId: r.rows[0].id, chunkSize: CHUNK }, 201);
}
