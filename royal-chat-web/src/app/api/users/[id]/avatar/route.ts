import { readFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser } from "@/server/auth";
import { UUID } from "@/server/conv";

const DIR = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "avatars");

// Anyone signed in can see a profile photo.
export async function GET(req: Request, ctx: RouteContext<"/api/users/[id]/avatar">) {
  if (!(await getUser(req))) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  try {
    const [buf, type] = await Promise.all([readFile(path.join(DIR, id)), readFile(path.join(DIR, id + ".type"), "utf8").catch(() => "image/jpeg")]);
    return new Response(buf, {
      headers: {
        "content-type": /^image\/(jpeg|png|webp)$/.test(type) ? type : "image/jpeg",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
        "cache-control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return fail("Not found.", 404);
  }
}
