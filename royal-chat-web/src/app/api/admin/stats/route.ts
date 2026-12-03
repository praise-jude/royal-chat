import { fail, getAdmin, json } from "@/server/auth";
import { pool } from "@/server/db";
import { activeLives } from "@/server/lives";

export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const q = async (sql: string) => (await pool.query(sql)).rows[0] as Record<string, number>;
  const [u, m, g, r, w, s] = await Promise.all([
    q("SELECT count(*)::int AS total, count(*) FILTER (WHERE created_at > now() - interval '1 day')::int AS today, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS week, count(*) FILTER (WHERE last_seen > now() - interval '2 minutes')::int AS online, count(*) FILTER (WHERE last_seen > now() - interval '1 day')::int AS active_day, count(*) FILTER (WHERE verified)::int AS verified, count(*) FILTER (WHERE suspended)::int AS suspended FROM users"),
    q("SELECT count(*)::int AS today, (SELECT count(*)::int FROM messages) AS total FROM messages WHERE created_at > now() - interval '1 day'"),
    q("SELECT count(*)::int AS today, COALESCE(sum(coins), 0)::int AS coins_today FROM gift_log WHERE created_at > now() - interval '1 day'"),
    q("SELECT count(*)::int AS open FROM reports WHERE status = 'open'"),
    q("SELECT COALESCE(sum(coins), 0)::int AS circulating FROM wallets"),
    q("SELECT (SELECT count(*)::int FROM statuses WHERE created_at > now() - interval '1 day') AS statuses_today, (SELECT count(*)::int FROM follows) AS follows, (SELECT count(*)::int FROM conversations WHERE kind = 'group') AS groups"),
  ]);
  const growth = (await pool.query("SELECT to_char(d, 'Mon DD') AS day, (SELECT count(*)::int FROM users WHERE created_at::date = d) AS n FROM generate_series(current_date - 13, current_date, interval '1 day') d ORDER BY d")).rows;
  return json({ users: u, messages: m, gifts: g, reports: r, wallets: w, extra: s, lives: activeLives().length, growth });
}
