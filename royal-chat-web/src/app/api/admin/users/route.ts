import { fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";

// Find members (by name, username, email or phone) or list the newest.
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase().replace(/[\\%_]/g, "\\$&");
  const like = `%${q}%`;
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.email, u.phone, u.verified, u.suspended, u.is_admin, u.created_at, u.last_seen,
            COALESCE(w.coins, 0) AS coins,
            (SELECT count(*)::int FROM messages m WHERE m.sender_id = u.id) AS messages,
            (SELECT count(*)::int FROM follows f WHERE f.followee_id = u.id) AS followers,
            (SELECT count(*)::int FROM reports r WHERE r.target_id = u.id AND r.status = 'open') AS open_reports
     FROM users u LEFT JOIN wallets w ON w.user_id = u.id
     WHERE $1 = '' OR u.username LIKE $2 OR lower(u.display_name) LIKE $2 OR lower(COALESCE(u.email, '')) LIKE $2 OR COALESCE(u.phone, '') LIKE $2
     ORDER BY u.created_at DESC LIMIT 100`,
    [q, like],
  );
  return json({
    users: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, email: r.email, phone: r.phone, verified: r.verified, suspended: r.suspended, isAdmin: r.is_admin, createdAt: r.created_at, lastSeen: r.last_seen, coins: r.coins, messages: r.messages, followers: r.followers, openReports: r.open_reports })),
  });
}
