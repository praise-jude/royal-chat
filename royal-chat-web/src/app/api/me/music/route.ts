import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";
import { audioType } from "@/server/audiotype";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "music");
const TYPES = new Set(["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg", "audio/wav", "audio/x-wav", "audio/webm"]);

// Set my profile song (MP3, M4A, AAC, OGG, WAV or WebM up to 8 MB).
export async function PUT(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const ge = await gateError(me.id, "music");
  if (ge) return fail(ge, 403);
  const rawTitle = (() => {
    try {
      return decodeURIComponent(req.headers.get("x-title") ?? "");
    } catch {
      return req.headers.get("x-title") ?? "";
    }
  })();
  const type = audioType(req.headers.get("content-type"), rawTitle);
  if (!type || !TYPES.has(type)) return fail("Use an MP3, M4A, AAC, OGG or WAV file.", 415);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > 15 * 1024 * 1024) return fail("Songs can be up to 15 MB.", 413);
  const title = (rawTitle.replace(/\.[a-z0-9]{2,4}$/i, "").trim() || "My song").slice(0, 80);
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, me.id), buf, { mode: 0o600 });
  await pool.query(
    "INSERT INTO profile_music (user_id, title, mime, size) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO UPDATE SET title = $2, mime = $3, size = $4, updated_at = now()",
    [me.id, title, type, buf.length],
  );
  return json({ title });
}

export async function DELETE(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  await pool.query("DELETE FROM profile_music WHERE user_id = $1", [me.id]);
  await unlink(path.join(DIR, me.id)).catch(() => {});
  return json({ ok: true });
}
