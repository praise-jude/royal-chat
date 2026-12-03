import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "catalog");
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// Set the picture of one of my catalogue items (JPEG / PNG / WebP up to 5 MB).
export async function PUT(req: Request, ctx: RouteContext<"/api/business/catalog/[id]/photo">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!TYPES.has(type)) return fail("Use a JPEG, PNG or WebP picture.", 415);
  if (!(await pool.query("SELECT 1 FROM catalog_items WHERE id = $1 AND user_id = $2", [id, me.id])).rowCount) return fail("Not found.", 404);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return fail("Pictures can be up to 5 MB.", 413);
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, id), buf, { mode: 0o600 });
  await pool.query("UPDATE catalog_items SET photo_mime = $2 WHERE id = $1", [id, type]);
  return json({ ok: true });
}
