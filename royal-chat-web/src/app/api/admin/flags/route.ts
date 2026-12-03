import { fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";

// Content the automatic abuse check flagged, newest first, with how often each person has been flagged this week.
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const status = new URL(req.url).searchParams.get("status") ?? "open";
  const { rows } = await pool.query(
    `SELECT f.id, f.source, f.excerpt, f.terms, f.status, f.created_at, f.conversation_id,
            u.id AS user_id, u.username, u.display_name, u.suspended,
            (SELECT count(*)::int FROM flags x WHERE x.user_id = f.user_id AND x.created_at > now() - interval '7 days') AS week
     FROM flags f JOIN users u ON u.id = f.user_id
     WHERE $1 = 'all' OR f.status = $1 ORDER BY f.created_at DESC LIMIT 150`,
    [status],
  );
  return json({
    flags: rows.map((r) => ({ id: Number(r.id), source: r.source, excerpt: r.excerpt, terms: r.terms, status: r.status, at: r.created_at, user: { id: r.user_id, username: r.username, name: r.display_name, suspended: r.suspended }, thisWeek: r.week })),
  });
}
