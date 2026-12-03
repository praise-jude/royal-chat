import { fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";

export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const status = new URL(req.url).searchParams.get("status") ?? "open";
  const { rows } = await pool.query(
    `SELECT r.id, r.reason, r.details, r.status, r.created_at, t.id AS target_id, t.username AS target_username, t.display_name AS target_name, t.suspended,
            p.username AS reporter_username, p.display_name AS reporter_name,
            (SELECT count(*)::int FROM reports x WHERE x.target_id = r.target_id) AS total_against
     FROM reports r JOIN users t ON t.id = r.target_id JOIN users p ON p.id = r.reporter_id
     WHERE $1 = 'all' OR r.status = $1 ORDER BY r.created_at DESC LIMIT 100`,
    [status],
  );
  return json({ reports: rows.map((r) => ({ id: Number(r.id), reason: r.reason, details: r.details, status: r.status, at: r.created_at, target: { id: r.target_id, username: r.target_username, name: r.target_name, suspended: r.suspended }, reporter: { username: r.reporter_username, name: r.reporter_name }, totalAgainst: r.total_against })) });
}
