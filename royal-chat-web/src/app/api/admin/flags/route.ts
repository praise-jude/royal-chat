import { fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";

// Content the automatic abuse check flagged, newest first, with how often each person has been flagged this week.
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const status = new URL(req.url).searchParams.get("status") ?? "open";
  const { rows } = await pool.query(
    `SELECT f.id, f.source, f.excerpt, f.terms, f.status, f.created_at, f.conversation_id, f.category, f.severity, f.score, f.note, f.urgent, f.hidden, f.action,
            u.id AS user_id, u.username, u.display_name, u.suspended,
            (SELECT count(*)::int FROM flags x WHERE x.user_id = f.user_id AND x.created_at > now() - interval '7 days') AS week
     FROM flags f JOIN users u ON u.id = f.user_id
     WHERE ($1 = 'all' OR f.status = $1) AND f.severity >= $2 ORDER BY f.urgent DESC, f.severity DESC, f.created_at DESC LIMIT 150`,
    [status, Math.min(3, Math.max(1, Number(new URL(req.url).searchParams.get("min") ?? 1) || 1))],
  );
  return json({
    flags: rows.map((r) => ({ id: Number(r.id), source: r.source, excerpt: r.excerpt, terms: r.terms, status: r.status, category: r.category ?? "profanity", urgent: r.urgent, hidden: r.hidden, action: r.action, severity: r.severity, score: r.score, note: r.note, at: r.created_at, user: { id: r.user_id, username: r.username, name: r.display_name, suspended: r.suspended }, thisWeek: r.week })),
  });
}
