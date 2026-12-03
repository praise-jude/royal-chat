import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { DAILY_COINS, wallet } from "@/server/gifts";
import { premiumOf } from "@/server/settings";

// Claim today's free coins (once per day).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  await wallet(me.id);
  const amount = (await premiumOf(me.id)) ? DAILY_COINS * 2 : DAILY_COINS;
  const r = await pool.query("UPDATE wallets SET coins = coins + $2, last_daily = (now() AT TIME ZONE 'utc')::date WHERE user_id = $1 AND last_daily IS DISTINCT FROM (now() AT TIME ZONE 'utc')::date RETURNING coins", [me.id, amount]);
  if (!r.rowCount) return fail("You already claimed today's coins. Come back tomorrow.", 409);
  return json({ coins: r.rows[0].coins, claimed: amount });
}
