import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

// The latest announcement from the team (shown as a dismissible banner).
export async function GET(req: Request) {
  if (!(await getUser(req))) return fail("Not signed in.", 401);
  const r = (await pool.query("SELECT id, title, body, created_at FROM announcements WHERE created_at > now() - interval '14 days' ORDER BY id DESC LIMIT 1")).rows[0];
  return json({ announcement: r ? { id: Number(r.id), title: r.title, body: r.body, at: r.created_at } : null });
}
