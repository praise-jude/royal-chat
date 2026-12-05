import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// Top supporters: who sent the most coins in gifts today or this week. ?to=<member> for one broadcaster, or leave it out for the whole app.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const u = new URL(req.url);
  const to = u.searchParams.get("to") ?? "";
  const period = u.searchParams.get("period") === "week" ? "week" : "day";
  if (to && !UUID.test(to)) return fail("Not found.", 404);
  const { rows } = await pool.query(
    `SELECT g.from_user AS id, us.display_name AS name, us.avatar_v, sum(g.coins)::int AS coins
       FROM gift_log g JOIN users us ON us.id = g.from_user
      WHERE g.created_at >= date_trunc($1, now()) AND ($2::uuid IS NULL OR g.to_user = $2::uuid)
      GROUP BY g.from_user, us.display_name, us.avatar_v ORDER BY coins DESC LIMIT 10`,
    [period, to || null],
  );
  return json({ period, top: rows.map((r) => ({ id: r.id as string, name: r.name as string, avatarV: r.avatar_v as number, coins: r.coins as number })) });
}
