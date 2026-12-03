import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { notifyUsers } from "@/server/notify";

export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const { rows } = await pool.query("SELECT id, title, body, created_at FROM announcements ORDER BY id DESC LIMIT 20");
  return json({ announcements: rows.map((r) => ({ id: Number(r.id), title: r.title, body: r.body, at: r.created_at })) });
}

// Send an announcement: shows as a banner in everyone's app and goes out as a notification.
export async function POST(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const b = await readJson(req);
  const title = String(b?.title ?? "").trim().slice(0, 80);
  const body = String(b?.body ?? "").trim().slice(0, 500);
  if (!title || !body) return fail("Add a title and a message.");
  const r = await pool.query("INSERT INTO announcements (title, body, created_by) VALUES ($1, $2, $3) RETURNING id", [title, body, admin.id]);
  const ids = (await pool.query("SELECT id FROM users WHERE NOT suspended")).rows.map((x) => x.id as string);
  void notifyUsers(ids, title, body, "", false).catch(() => {});
  await audit(admin.id, "announcement", null, title);
  return json({ id: Number(r.rows[0].id) }, 201);
}
