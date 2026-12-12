import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { UUID } from "@/server/conv";
import { pool } from "@/server/db";
import { moderate, postingBlock } from "@/server/moderation";
import { POST_PHOTOS, listPosts, postId, postVisible } from "@/server/posts";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

// The feed. ?before=<post id> for the next page, ?user=<id> for one member's posts.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const q = new URL(req.url).searchParams;
  const user = q.get("user");
  return json({ posts: await listPosts(me.id, { before: postId(q.get("before") ?? ""), author: user && UUID.test(user) ? user : null }) });
}

// New post or repost. JSON { body, repostOf? }, or a picture as the request body with its caption in x-body (URL-encoded).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  let text = "";
  let photo: Buffer | null = null;
  let repostOf: number | null = null;
  if (TYPES.has(type)) {
    photo = Buffer.from(await req.arrayBuffer());
    if (photo.length === 0 || photo.length > 8 * 1024 * 1024) return fail("Pictures can be up to 8 MB.", 413);
    try {
      text = decodeURIComponent(req.headers.get("x-body") ?? "").trim();
    } catch {}
  } else {
    const b = await readJson(req);
    if (!b) return fail("Use text, or a JPEG, PNG or WebP picture.", 415);
    text = String(b.body ?? "").trim();
    if (b.repostOf != null) {
      repostOf = postId(String(b.repostOf));
      if (!repostOf || !(await postVisible(me.id, repostOf))) return fail("That post is no longer available.", 404);
      // Reposting a plain repost reposts the original.
      const o = (await pool.query("SELECT repost_of FROM posts WHERE id = $1 AND is_repost AND body = ''", [repostOf])).rows[0];
      if (o) {
        repostOf = o.repost_of ? Number(o.repost_of) : null;
        if (!repostOf || !(await postVisible(me.id, repostOf))) return fail("That post is no longer available.", 404);
      }
    }
  }
  if (text.length > 2000) return fail("Posts can be up to 2000 characters.");
  if (!text && !photo && !repostOf) return fail("Write something or add a picture.");
  const blocked = await postingBlock(me.id);
  if (blocked) return fail(blocked, 403);
  if (tooMany(`post:${me.id}`, 30)) return fail("You're posting too fast. Try again in a few minutes.", 429);

  const r = await pool.query("INSERT INTO posts (user_id, body, photo_mime, is_repost, repost_of) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING id", [me.id, text, photo ? type : null, repostOf !== null, repostOf]);
  if (!r.rowCount) return fail("You've already reposted this.", 409);
  const id = Number(r.rows[0].id);
  if (photo) {
    await mkdir(POST_PHOTOS, { recursive: true });
    await writeFile(path.join(POST_PHOTOS, String(id)), photo, { mode: 0o600 });
  }
  const g = text ? await moderate(me.id, "post", text, { ref: String(id) }) : {};
  const [post] = await listPosts(me.id, { only: id });
  return json({ post, warning: g.warning }, 201);
}

// Undo my plain repost of ?repostOf=<post id>.
export async function DELETE(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const of = postId(new URL(req.url).searchParams.get("repostOf") ?? "");
  if (!of) return fail("Bad request.");
  await pool.query("DELETE FROM posts WHERE user_id = $1 AND repost_of = $2 AND is_repost AND body = ''", [me.id, of]);
  return json({ ok: true });
}
