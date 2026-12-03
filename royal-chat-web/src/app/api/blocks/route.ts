import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query("SELECT u.id, u.username, u.display_name FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = $1 ORDER BY b.created_at DESC", [me.id]);
  return json({ blocked: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name })) });
}
