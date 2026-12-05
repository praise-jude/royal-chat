import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { audit, fail, getAdmin, json, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { MAX_BG, MAX_SOUND, cleanName, looksActive, sniff, virusCheck } from "@/server/liveassets";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "live-assets");

// Admin list: every background, sound and reaction pack (including switched-off ones).
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const [assets, packs] = await Promise.all([
    pool.query("SELECT id, kind, name, slug, category, mime, size, active, created_at FROM live_assets ORDER BY kind, (slug IS NULL), name"),
    pool.query("SELECT id, name, emojis, active, created_at FROM live_packs ORDER BY created_at"),
  ]);
  return json({ assets: assets.rows, packs: packs.rows });
}

// Upload a background picture or a sound effect. The file is the raw request body; headers: x-kind (background | sound), x-name, x-category (sounds).
export async function POST(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  if (tooMany(`liveasset:${admin.id}`, 30)) return fail("Too many uploads. Try again in a few minutes.", 429);
  const kind = req.headers.get("x-kind");
  if (kind !== "background" && kind !== "sound") return fail("Choose background or sound.");
  const dec = (h: string) => {
    try {
      return decodeURIComponent(req.headers.get(h) ?? "");
    } catch {
      return "";
    }
  };
  const name = cleanName(dec("x-name"));
  if (!name) return fail("Give it a name.");
  const category = dec("x-category");
  if (kind === "sound" && !["welcome", "celebrate", "gift", "interact"].includes(category)) return fail("Pick a sound category.");
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0) return fail("That file is empty.");
  if (buf.length > (kind === "background" ? MAX_BG : MAX_SOUND)) return fail(kind === "background" ? "Backgrounds can be up to 2 MB." : "Sound effects can be up to 1 MB.", 413);
  const type = sniff(buf);
  if (!type || type.family !== (kind === "background" ? "image" : "audio")) return fail(kind === "background" ? "Use a PNG, JPEG or WebP picture." : "Use an MP3, OGG, WAV or M4A sound.", 415);
  if (looksActive(buf)) return fail("That file contains code, not just a picture or sound, so it was refused.", 415);
  const id = randomUUID();
  await mkdir(DIR, { recursive: true });
  const file = path.join(DIR, id);
  await writeFile(file, buf, { mode: 0o600 });
  const bad = await virusCheck(file);
  if (bad) {
    await unlink(file).catch(() => {});
    return fail(bad, 422);
  }
  await pool.query("INSERT INTO live_assets (id, kind, name, category, mime, size, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)", [id, kind, name, kind === "sound" ? category : null, type.mime, buf.length, admin.id]);
  await audit(admin.id, "live-asset-add", null, `${kind}: ${name}`);
  return json({ id }, 201);
}
