import { fail, getAdmin, json } from "@/server/auth";
import { activeCallCount } from "@/server/calls";
import { pool } from "@/server/db";
import { activeLives } from "@/server/lives";

// Live video management for admins: who is live, simple totals, health, and open reports about broadcasts.
// Private calls are never shown here (only how many are active), and private lives show only their title and host.
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const lives = activeLives();
  const [totals, reports] = await Promise.all([
    pool.query(
      `SELECT count(*) FILTER (WHERE started_at >= date_trunc('day', now()))::int AS today,
              count(*) FILTER (WHERE started_at >= date_trunc('month', now()))::int AS month,
              coalesce(sum(total_viewers) FILTER (WHERE started_at >= date_trunc('day', now())), 0)::int AS viewers_today,
              count(*) FILTER (WHERE ended_by = 'admin' AND started_at >= date_trunc('month', now()))::int AS stopped_month
         FROM live_sessions`,
    ),
    pool.query(
      `SELECT r.id, r.reason, r.details, r.created_at, t.id AS host_id, t.display_name AS host_name, p.display_name AS reporter
         FROM reports r JOIN users t ON t.id = r.target_id JOIN users p ON p.id = r.reporter_id
        WHERE r.reason LIKE 'Live:%' AND r.status = 'open' ORDER BY r.created_at DESC LIMIT 30`,
    ),
  ]);
  const t = totals.rows[0];
  return json({
    lives: lives.map((l) => ({ id: l.id, title: l.title, visibility: l.visibility, host: l.host, viewers: l.viewers.size, startedAt: l.startedAt, coins: l.coins })),
    stats: {
      activeLives: lives.length,
      activeCalls: activeCallCount(),
      liveViewers: lives.reduce((n, l) => n + l.viewers.size, 0),
      sessionsToday: t.today,
      sessionsMonth: t.month,
      viewersToday: t.viewers_today,
      stoppedMonth: t.stopped_month,
      openReports: reports.rowCount ?? 0,
    },
    health: { signaling: "ok", turn: !!(process.env.TWILIO_ACCOUNT_SID || (process.env.TURN_USER && process.env.TURN_PASS && process.env.TURN_URLS)), provider: "Self-hosted WebRTC (peer-to-peer) with a relay server for hard networks. No per-minute video provider fees." },
    reports: reports.rows.map((r) => ({ id: Number(r.id), reason: r.reason, details: r.details, at: r.created_at, hostId: r.host_id, hostName: r.host_name, reporter: r.reporter })),
  });
}
