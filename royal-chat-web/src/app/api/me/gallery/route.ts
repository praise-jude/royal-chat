import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "gallery");
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// Add a picture to my profile gallery (JPEG / PNG / WebP up to 5 MB, up to 12 pictures).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const ge = await gateError(me.id, "gallery");
  if (ge) return fail(ge, 403);
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!TYPES.has(type)) return fail("Use a JPEG, PNG or WebP picture.", 415);
  const n = (await pool.query("SELECT count(*)::int AS n FROM profile_photos WHERE user_id = $1", [me.id])).rows[0].n;
  if (n >= 12) return fail("Your gallery is full (12 pictures). Remove one first.", 409);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return fail("Pictures can be up to 5 MB.", 413);
  const caption = decodeURIComponent(req.headers.get("x-caption") ?? "").slice(0, 120) || null;
  const r = await pool.query("INSERT INTO profile_photos (user_id, mime, size, caption) VALUES ($1, $2, $3, $4) RETURNING id", [me.id, type, buf.length, caption]);
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, r.rows[0].id), buf, { mode: 0o600 });
  return json({ id: r.rows[0].id }, 201);
}
