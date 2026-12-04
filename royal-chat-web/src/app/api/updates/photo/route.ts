import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";
import { moderate, postingBlock } from "@/server/moderation";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "status");
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// Post a photo status. The picture is the request body; the caption is in the x-body header (URL-encoded).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const ge = await gateError(me.id, "photo_status");
  if (ge) return fail(ge, 403);
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!TYPES.has(type)) return fail("Use a JPEG, PNG or WebP picture.", 415);
  const blocked = await postingBlock(me.id);
  if (blocked) return fail(blocked, 403);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > 8 * 1024 * 1024) return fail("Pictures can be up to 8 MB.", 413);
  let caption = "";
  try {
    caption = decodeURIComponent(req.headers.get("x-body") ?? "").trim().slice(0, 280);
  } catch {}
  const r = await pool.query("INSERT INTO statuses (user_id, body, photo_mime) VALUES ($1, $2, $3) RETURNING id, created_at", [me.id, caption, type]);
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, String(r.rows[0].id)), buf, { mode: 0o600 });
  const g = caption ? await moderate(me.id, "status", caption, { ref: String(r.rows[0].id) }) : {};
  return json({ status: { id: Number(r.rows[0].id), body: caption, at: r.rows[0].created_at, viewed: true }, warning: g.warning, hidden: g.hidden }, 201);
}
