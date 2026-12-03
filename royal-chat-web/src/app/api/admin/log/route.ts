import { fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";

export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const { rows } = await pool.query(
    `SELECT l.id, l.action, l.detail, l.created_at, a.username AS admin, t.username AS target
     FROM admin_log l LEFT JOIN users a ON a.id = l.admin_id LEFT JOIN users t ON t.id = l.target_id ORDER BY l.id DESC LIMIT 100`,
  );
  return json({ log: rows.map((r) => ({ id: Number(r.id), action: r.action, detail: r.detail, at: r.created_at, admin: r.admin, target: r.target })) });
}
