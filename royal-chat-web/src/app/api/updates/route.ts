import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { moderate, postingBlock } from "@/server/moderation";
import { BACKGROUNDS, CAN_SEE } from "@/server/status";

type Group = {
  user: { id: string; username: string; displayName: string; avatarV: number; verified: boolean };
  mine: boolean;
  statuses: { id: number; body: string; at: string; viewed: boolean; bg: string | null; photo: boolean; likes: number; liked: boolean; views: number }[];
};

// Status feed: the last 24 hours of statuses from me, people I chat with, my friends and people I follow, grouped by person.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT s.id, s.body, s.created_at, s.bg, (s.photo_mime IS NOT NULL) AS photo, u.id AS user_id, u.username, u.display_name, u.avatar_v, u.verified,
            EXISTS (SELECT 1 FROM status_views v WHERE v.status_id = s.id AND v.viewer_id = $1) AS viewed,
            (SELECT count(*)::int FROM status_likes l WHERE l.status_id = s.id) AS likes,
            EXISTS (SELECT 1 FROM status_likes l WHERE l.status_id = s.id AND l.user_id = $1) AS liked,
            (SELECT count(*)::int FROM status_views v WHERE v.status_id = s.id AND v.viewer_id <> s.user_id) AS views
     FROM statuses s JOIN users u ON u.id = s.user_id
     WHERE s.created_at > now() - interval '24 hours' AND (NOT s.hidden OR s.user_id = $1) AND ${CAN_SEE}
     ORDER BY s.id`,
    [me.id],
  );
  const groups = new Map<string, Group>();
  for (const r of rows) {
    const g: Group = groups.get(r.user_id) ?? {
      user: { id: r.user_id, username: r.username, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified },
      mine: r.user_id === me.id,
      statuses: [],
    };
    g.statuses.push({ id: Number(r.id), body: r.body, at: r.created_at, viewed: r.viewed || r.user_id === me.id, bg: r.bg, photo: r.photo, likes: r.likes, liked: r.liked, views: r.user_id === me.id ? r.views : 0 });
    groups.set(r.user_id, g);
  }
  const list = [...groups.values()].sort((a, b) => Number(b.mine) - Number(a.mine) || Number(b.statuses.some((s) => !s.viewed)) - Number(a.statuses.some((s) => !s.viewed)));
  return json({ groups: list });
}

// Post a text status, optionally on a coloured background.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const body = await readJson(req);
  const text = String(body?.body ?? "").trim();
  const bg = BACKGROUNDS.includes(body?.bg as never) ? String(body?.bg) : null;
  if (text.length < 1 || text.length > 280) return fail("Status must be 1-280 characters.");
  const blocked = await postingBlock(me.id);
  if (blocked) return fail(blocked, 403);
  const { rows } = await pool.query("INSERT INTO statuses (user_id, body, bg) VALUES ($1, $2, $3) RETURNING id, created_at", [me.id, text, bg]);
  const g = await moderate(me.id, "status", text, { ref: String(rows[0].id) });
  return json({ status: { id: Number(rows[0].id), body: text, at: rows[0].created_at, viewed: true }, warning: g.warning, hidden: g.hidden }, 201);
}
