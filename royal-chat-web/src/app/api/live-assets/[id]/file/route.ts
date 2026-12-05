import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { fail, getUser } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "live-assets");

// Sends one approved asset to a signed-in member. The stored type is always used, and the headers stop it being run as anything else.
export async function GET(req: Request, ctx: RouteContext<"/api/live-assets/[id]/file">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const r = (await pool.query("SELECT mime, size FROM live_assets WHERE id = $1 AND active", [id])).rows[0];
  if (!r) return fail("Not found.", 404);
  const file = path.join(DIR, id);
  await stat(file).catch(() => null);
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: { "content-type": r.mime, "content-length": String(r.size), "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "private, max-age=86400" },
  });
}
