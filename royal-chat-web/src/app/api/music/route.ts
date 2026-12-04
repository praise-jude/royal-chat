import { mkdir, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fail, getUser, json, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { audioType } from "@/server/audiotype";
import { gateError } from "@/server/gates";
import { assess } from "@/server/moderation";
import { storage } from "@/server/billing";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "music");
const TYPES = new Set(["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "audio/ogg", "audio/wav", "audio/x-wav", "audio/webm"]);
const MAX_BYTES = 15 * 1024 * 1024;

// The shared music library: newest first, with optional search (?q=).
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60).replace(/[%_\\]/g, "");
  const { rows } = await pool.query(
    `SELECT t.id, t.title, t.artist, t.duration_ms, t.plays, t.uploader_id, u.display_name AS uploader
     FROM music_tracks t JOIN users u ON u.id = t.uploader_id
     WHERE NOT t.hidden AND ($1 = '' OR t.title ILIKE '%' || $1 || '%' OR t.artist ILIKE '%' || $1 || '%')
     ORDER BY t.created_at DESC LIMIT 200`,
    [q],
  );
  return json({ tracks: rows.map((r) => ({ id: r.id, title: r.title, artist: r.artist, durationMs: r.duration_ms, plays: r.plays, uploader: r.uploader, mine: r.uploader_id === me.id })) });
}

// Add a song. The audio file is the request body. Headers: Content-Type = the file's type, X-Title, X-Artist (both
// URL-encoded), X-Duration-Ms = length of the song, X-Rights = "1" (the person confirms they may share this music).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const ge = await gateError(me.id, "music");
  if (ge) return fail(ge, 403);
  if (tooMany(`music:${me.id}`, 10)) return fail("Too many uploads. Try again in a few minutes.", 429);
  if (req.headers.get("x-rights") !== "1") return fail("Please confirm you own this music or have permission to share it.", 400);
  const dec = (h: string) => {
    try {
      return decodeURIComponent(req.headers.get(h) ?? "").trim();
    } catch {
      return "";
    }
  };
  const type = audioType(req.headers.get("content-type"), dec("x-file") || dec("x-title"));
  if (!type || !TYPES.has(type)) return fail("Use an MP3, M4A, AAC, OGG or WAV file.", 415);
  const title = dec("x-title").replace(/\.[a-z0-9]{2,4}$/i, "").slice(0, 100);
  const artist = dec("x-artist").slice(0, 100);
  const dur = Math.round(Number(req.headers.get("x-duration-ms")));
  if (!title) return fail("Give the song a title.");
  if (!Number.isFinite(dur) || dur < 5_000 || dur > 1_500_000) return fail("Songs must be between 5 seconds and 25 minutes.");
  const bad = await assess(`${title} ${artist}`);
  if (bad && bad.severity >= 2 && !bad.contextual) return fail("That title or artist name isn't allowed. Please change it.", 422);
  if ((await pool.query("SELECT count(*)::int AS n FROM music_tracks WHERE uploader_id = $1 AND NOT hidden", [me.id])).rows[0].n >= 30) return fail("You can have up to 30 songs in the library. Remove one first.", 409);

  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > MAX_BYTES) return fail("Songs can be up to 15 MB.", 413);
  const sp = await storage(me.id);
  if (sp.used + buf.length > sp.quota) return fail("Your cloud storage is full. Free some space or get more in Settings → Plans & billing.", 413);
  const id = randomUUID();
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, id), buf, { mode: 0o600 });
  try {
    await pool.query("INSERT INTO music_tracks (id, uploader_id, title, artist, mime, size, duration_ms) VALUES ($1, $2, $3, $4, $5, $6, $7)", [id, me.id, title, artist, type, buf.length, dur]);
  } catch (e) {
    await unlink(path.join(DIR, id)).catch(() => {});
    throw e;
  }
  return json({ id }, 201);
}
