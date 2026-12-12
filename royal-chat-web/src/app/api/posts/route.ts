import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, open, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { UUID } from "@/server/conv";
import { pool } from "@/server/db";
import { moderate, postingBlock } from "@/server/moderation";
import { POST_PHOTOS, listPosts, postId, postVisible } from "@/server/posts";
import { MAX_PHOTO, MAX_VIDEO, PHOTO_TYPES, VIDEO_TYPES } from "@/lib/posts";

/** Streams an uploaded picture or video to a temporary file, stopping at the size limit. */
async function receive(req: Request, type: string): Promise<{ file: string } | { error: Response }> {
  const video = VIDEO_TYPES.includes(type);
  const max = video ? MAX_VIDEO : MAX_PHOTO;
  const tooBig = () => fail(`${video ? "Videos" : "Pictures"} can be up to ${max / 1048576} MB.`, 413);
  if (Number(req.headers.get("content-length") ?? 0) > max) return { error: tooBig() };
  if (!req.body) return { error: fail("That file is empty.") };
  await mkdir(POST_PHOTOS, { recursive: true });
  const file = path.join(POST_PHOTOS, `tmp-${randomUUID()}`);
  let size = 0;
  const limiter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > max) controller.error(new Error("too large"));
      else controller.enqueue(chunk);
    },
  });
  const drop = async (error: Response) => {
    await unlink(file).catch(() => {});
    return { error };
  };
  try {
    await pipeline(Readable.fromWeb(req.body.pipeThrough(limiter) as never), createWriteStream(file, { mode: 0o600 }));
  } catch {
    return drop(size > max ? tooBig() : fail("Upload failed."));
  }
  if (size === 0) return drop(fail("That file is empty."));
  // A video must really be one: MP4/MOV files carry "ftyp" near the start, WebM starts with its own four bytes.
  if (video) {
    const head = Buffer.alloc(12);
    const h = await open(file);
    await h.read(head, 0, 12, 0);
    await h.close();
    const real = type === "video/webm" ? head.readUInt32BE(0) === 0x1a45dfa3 : head.toString("latin1", 4, 8) === "ftyp";
    if (!real) return drop(fail("That doesn't look like a video file.", 415));
  }
  return { file };
}

// The feed. ?before=<post id> for the next page, ?user=<id> for one member's posts.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const q = new URL(req.url).searchParams;
  const user = q.get("user");
  return json({ posts: await listPosts(me.id, { before: postId(q.get("before") ?? ""), author: user && UUID.test(user) ? user : null }) });
}

// New post or repost. JSON { body, repostOf? }, or a picture or video as the request body with its caption in x-body (URL-encoded).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const blocked = await postingBlock(me.id);
  if (blocked) return fail(blocked, 403);
  if (tooMany(`post:${me.id}`, 30)) return fail("You're posting too fast. Try again in a few minutes.", 429);
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  let text = "";
  let media: string | null = null; // the uploaded file, until the post has its number
  let repostOf: number | null = null;
  if (PHOTO_TYPES.includes(type) || VIDEO_TYPES.includes(type)) {
    const got = await receive(req, type);
    if ("error" in got) return got.error;
    media = got.file;
    try {
      text = decodeURIComponent(req.headers.get("x-body") ?? "").trim();
    } catch {}
  } else {
    const b = await readJson(req);
    if (!b) return fail("Use text, a JPEG, PNG or WebP picture, or an MP4, WebM or MOV video.", 415);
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
  if (text.length > 2000) {
    if (media) await unlink(media).catch(() => {});
    return fail("Posts can be up to 2000 characters.");
  }
  if (!text && !media && !repostOf) return fail("Write something or add a picture or video.");

  const r = await pool.query("INSERT INTO posts (user_id, body, photo_mime, is_repost, repost_of) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING id", [me.id, text, media ? type : null, repostOf !== null, repostOf]);
  if (!r.rowCount) return fail("You've already reposted this.", 409);
  const id = Number(r.rows[0].id);
  if (media) await rename(media, path.join(POST_PHOTOS, String(id)));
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
