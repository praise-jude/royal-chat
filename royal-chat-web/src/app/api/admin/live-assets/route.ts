import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { audit, fail, getAdmin, json, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";
import { MAX_BG, MAX_SOUND, MAX_STICKER, cleanName, looksActive, scannerInstalled, sniff, virusScan } from "@/server/liveassets";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "live-assets");

// Admin list: every background, sound and reaction pack (including switched-off ones).
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const [assets, packs] = await Promise.all([
    pool.query("SELECT id, kind, name, slug, category, pack_id, mime, size, active, scan, created_at FROM live_assets ORDER BY kind, (slug IS NULL), name"),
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
  if (kind !== "background" && kind !== "sound" && kind !== "sticker") return fail("Choose background, sound or sticker.");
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
  let packId: string | null = null;
  if (kind === "sticker") {
    packId = dec("x-pack");
    if (!UUID.test(packId) || !(await pool.query("SELECT 1 FROM live_packs WHERE id = $1", [packId])).rowCount) return fail("Pick the reaction pack this sticker belongs to.");
    if ((await pool.query("SELECT count(*)::int AS n FROM live_assets WHERE pack_id = $1", [packId])).rows[0].n >= 12) return fail("A pack can have up to 12 stickers.", 409);
  }
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0) return fail("That file is empty.");
  const cap = kind === "background" ? MAX_BG : kind === "sound" ? MAX_SOUND : MAX_STICKER;
  if (buf.length > cap) return fail(kind === "background" ? "Backgrounds can be up to 2 MB." : kind === "sound" ? "Sound effects can be up to 1 MB." : "Stickers can be up to 200 KB.", 413);
  const type = sniff(buf);
  if (!type || type.family !== (kind === "sound" ? "audio" : "image")) return fail(kind === "sound" ? "Use an MP3, OGG, WAV or M4A sound." : "Use a PNG, JPEG or WebP picture.", 415);
  if (looksActive(buf)) return fail("That file contains code, not just a picture or sound, so it was refused.", 415);
  const id = randomUUID();
  await mkdir(DIR, { recursive: true });
  const file = path.join(DIR, id);
  await writeFile(file, buf, { mode: 0o600 });
  // With a virus scanner installed the file waits switched off until it has been scanned (about a minute); without one it is used straight away.
  const scanning = scannerInstalled();
  await pool.query("INSERT INTO live_assets (id, kind, name, category, pack_id, mime, size, created_by, active, scan) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [id, kind, name, kind === "sound" ? category : null, packId, type.mime, buf.length, admin.id, !scanning, scanning ? "pending" : "clean"]);
  await audit(admin.id, "live-asset-add", null, `${kind}: ${name}`);
  if (scanning) {
    void virusScan(file).then(async (result) => {
      if (result === "clean") await pool.query("UPDATE live_assets SET active = true, scan = 'clean' WHERE id = $1", [id]);
      else if (result === "infected") {
        await pool.query("DELETE FROM live_assets WHERE id = $1", [id]);
        await unlink(file).catch(() => {});
        await audit(admin.id, "live-asset-virus", null, `${kind}: ${name} (deleted)`);
      } else await pool.query("UPDATE live_assets SET scan = 'error' WHERE id = $1", [id]);
    }).catch(() => {});
  }
  return json({ id, scanning }, 201);
}
