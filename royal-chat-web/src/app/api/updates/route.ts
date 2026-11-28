import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

type Group = {
  user: { id: string; username: string; displayName: string };
  mine: boolean;
  statuses: { id: number; body: string; at: string; viewed: boolean }[];
};

// Status feed: the last 24 hours of statuses from me and from people I have a chat with, grouped by person.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT s.id, s.body, s.created_at, u.id AS user_id, u.username, u.display_name,
            EXISTS (SELECT 1 FROM status_views v WHERE v.status_id = s.id AND v.viewer_id = $1) AS viewed
     FROM statuses s JOIN users u ON u.id = s.user_id
     WHERE s.created_at > now() - interval '24 hours'
       AND (s.user_id = $1 OR s.user_id IN (
              SELECT CASE WHEN user_a = $1 THEN user_b ELSE user_a END
              FROM conversations WHERE user_a = $1 OR user_b = $1))
     ORDER BY s.id`,
    [me.id],
  );
  const groups = new Map<string, Group>();
  for (const r of rows) {
    const g: Group = groups.get(r.user_id) ?? {
      user: { id: r.user_id, username: r.username, displayName: r.display_name },
      mine: r.user_id === me.id,
      statuses: [],
    };
    g.statuses.push({ id: Number(r.id), body: r.body, at: r.created_at, viewed: r.viewed || r.user_id === me.id });
    groups.set(r.user_id, g);
  }
  // Mine first, then people with unviewed statuses, then the rest.
  const list = [...groups.values()].sort(
    (a, b) =>
      Number(b.mine) - Number(a.mine) || Number(b.statuses.some((s) => !s.viewed)) - Number(a.statuses.some((s) => !s.viewed)),
  );
  return json({ groups: list });
}

export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const body = await readJson(req);
  const text = String(body?.body ?? "").trim();
  if (text.length < 1 || text.length > 280) return fail("Status must be 1-280 characters.");
  const { rows } = await pool.query("INSERT INTO statuses (user_id, body) VALUES ($1, $2) RETURNING id, created_at", [
    me.id,
    text,
  ]);
  return json({ status: { id: Number(rows[0].id), body: text, at: rows[0].created_at, viewed: true } }, 201);
}
