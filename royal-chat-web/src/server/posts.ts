import path from "node:path";
import { pool } from "./db";

export const POST_PHOTOS = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads"), "posts");
export const KINDS = ["like", "love", "celebrate", "support", "insightful", "respect"];

/** SQL: may viewer $1 see content by `col`? Every member can, except across a block or from a suspended account. */
export const visibleAuthor = (col: string) => `(
  NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = $1 AND b.blocked_id = ${col}) OR (b.user_id = ${col} AND b.blocked_id = $1))
  AND NOT EXISTS (SELECT 1 FROM users su WHERE su.id = ${col} AND su.suspended)
)`;
export const canSeePost = (p: string) => `((NOT ${p}.hidden OR ${p}.user_id = $1) AND ${visibleAuthor(`${p}.user_id`)})`;

export async function postVisible(viewer: string, id: number): Promise<boolean> {
  return !!(await pool.query(`SELECT 1 FROM posts p WHERE p.id = $2 AND ${canSeePost("p")}`, [viewer, id])).rowCount;
}

export const postId = (s: string) => {
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

type Card = { id: number; body: string; at: string; photo: boolean; video: boolean; author: { id: string; username: string; displayName: string; avatarV: number; verified: boolean } };

const card = (r: Record<string, unknown>, p: string): Card => ({
  id: Number(r[`${p}id`]),
  body: r[`${p}body`] as string,
  at: r[`${p}at`] as string,
  photo: r[`${p}photo`] as boolean,
  video: r[`${p}video`] as boolean,
  author: { id: r[`${p}user_id`] as string, username: r[`${p}username`] as string, displayName: r[`${p}display_name`] as string, avatarV: r[`${p}avatar_v`] as number, verified: r[`${p}verified`] as boolean },
});

const COLS = (p: string, u: string, as: string) =>
  `${p}.id AS ${as}id, ${p}.body AS ${as}body, ${p}.created_at AS ${as}at, COALESCE(${p}.photo_mime LIKE 'image/%', false) AS ${as}photo, COALESCE(${p}.photo_mime LIKE 'video/%', false) AS ${as}video, ${u}.id AS ${as}user_id, ${u}.username AS ${as}username, ${u}.display_name AS ${as}display_name, ${u}.avatar_v AS ${as}avatar_v, ${u}.verified AS ${as}verified`;

/** The feed (newest first, 20 at a time), or a single post when `only` is given. Counts skip blocked people's content. */
export async function listPosts(viewer: string, opts: { before?: number | null; only?: number; author?: string | null } = {}) {
  const { rows } = await pool.query(
    `SELECT ${COLS("p", "u", "")}, p.is_repost, p.hidden,
            ${COLS("o", "ou", "o_")},
            (SELECT COALESCE(json_object_agg(k.kind, k.n), '{}'::json) FROM (SELECT kind, count(*)::int AS n FROM post_reactions WHERE post_id = p.id GROUP BY kind) k) AS reactions,
            (SELECT kind FROM post_reactions WHERE post_id = p.id AND user_id = $1) AS mine_kind,
            (SELECT count(*)::int FROM post_comments c WHERE c.post_id = p.id AND (NOT c.hidden OR c.user_id = $1) AND ${visibleAuthor("c.user_id")}) AS comments,
            (SELECT count(*)::int FROM posts r WHERE r.repost_of = COALESCE(o.id, p.id) AND r.is_repost) AS reposts,
            EXISTS (SELECT 1 FROM posts r WHERE r.repost_of = COALESCE(o.id, p.id) AND r.user_id = $1 AND r.is_repost AND r.body = '') AS reposted
     FROM posts p JOIN users u ON u.id = p.user_id
     LEFT JOIN posts o ON o.id = p.repost_of AND ${canSeePost("o")}
     LEFT JOIN users ou ON ou.id = o.user_id
     WHERE ${canSeePost("p")}
       AND ($2::bigint IS NULL OR p.id < $2)
       AND ($3::bigint IS NULL OR p.id = $3)
       AND ($4::uuid IS NULL OR p.user_id = $4)
     ORDER BY p.id DESC LIMIT 20`,
    [viewer, opts.before ?? null, opts.only ?? null, opts.author ?? null],
  );
  return rows.map((r) => ({
    ...card(r, ""),
    mine: r.user_id === viewer,
    hidden: r.hidden as boolean,
    repost: r.is_repost ? { original: r.o_id ? card(r, "o_") : null } : null,
    reactions: r.reactions as Record<string, number>,
    myReaction: (r.mine_kind as string | null) ?? null,
    comments: r.comments as number,
    reposts: r.reposts as number,
    reposted: r.reposted as boolean,
  }));
}
