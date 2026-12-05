import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { GIFTS } from "@/server/gifts";

// Creator earnings: the gifts I received (in coins), my best supporters, and my recent gift history. Only about me.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const [totals, supporters, history, sent] = await Promise.all([
    pool.query(
      `SELECT coalesce(sum(coins) FILTER (WHERE created_at >= date_trunc('day', now())), 0)::int AS today,
              coalesce(sum(coins) FILTER (WHERE created_at >= date_trunc('week', now())), 0)::int AS week,
              coalesce(sum(coins) FILTER (WHERE created_at >= date_trunc('month', now())), 0)::int AS month,
              coalesce(sum(coins), 0)::int AS total, count(*)::int AS gifts
         FROM gift_log WHERE to_user = $1`,
      [me.id],
    ),
    pool.query(
      `SELECT g.from_user AS id, u.display_name AS name, sum(g.coins)::int AS coins
         FROM gift_log g JOIN users u ON u.id = g.from_user WHERE g.to_user = $1 AND g.created_at >= date_trunc('week', now())
        GROUP BY g.from_user, u.display_name ORDER BY coins DESC LIMIT 5`,
      [me.id],
    ),
    pool.query(
      `SELECT g.id, g.gift, g.qty, g.coins, g.context, g.created_at, u.display_name AS from_name
         FROM gift_log g JOIN users u ON u.id = g.from_user WHERE g.to_user = $1 ORDER BY g.created_at DESC LIMIT 30`,
      [me.id],
    ),
    pool.query("SELECT coalesce(sum(coins), 0)::int AS coins FROM gift_log WHERE from_user = $1", [me.id]),
  ]);
  const t = totals.rows[0];
  return json({
    today: t.today,
    week: t.week,
    month: t.month,
    total: t.total,
    gifts: t.gifts,
    spent: sent.rows[0].coins,
    supporters: supporters.rows.map((r) => ({ id: r.id as string, name: r.name as string, coins: r.coins as number })),
    history: history.rows.map((r) => {
      const g = GIFTS.find((x) => x.id === r.gift);
      return { id: String(r.id), emoji: g?.emoji ?? "🎁", gift: g?.name ?? String(r.gift), qty: r.qty as number, coins: r.coins as number, from: r.from_name as string, where: r.context as string, at: r.created_at as string };
    }),
  });
}
