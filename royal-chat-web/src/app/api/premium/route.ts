import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { isPremium } from "@/server/settings";
import { wallet } from "@/server/gifts";

const PREMIUM_COINS_PER_MONTH = 300;
const PERKS = [
  "Gold crown badge next to your name",
  "Double daily coins (50 instead of 25)",
  "Pin up to 10 chats (instead of 3)",
  "Schedule up to 100 messages (instead of 5)",
  "Smart auto-reply: keyword rules and AI replies",
];

// Premium is paid for with in-app coins for now (no card payments yet). Each month adds 30 days.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const u = (await pool.query("SELECT premium_until FROM users WHERE id = $1", [me.id])).rows[0];
  return json({ premium: isPremium(u?.premium_until), until: u?.premium_until ?? null, price: PREMIUM_COINS_PER_MONTH, perks: PERKS, coins: (await wallet(me.id)).coins });
}

export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const months = Math.min(12, Math.max(1, Math.floor(Number((await readJson(req))?.months ?? 1)) || 1));
  const cost = PREMIUM_COINS_PER_MONTH * months;
  await wallet(me.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query("UPDATE wallets SET coins = coins - $2 WHERE user_id = $1 AND coins >= $2 RETURNING coins", [me.id, cost]);
    if (!r.rowCount) {
      await client.query("ROLLBACK");
      return fail(`Royal Premium costs ${cost} coins. Claim your daily coins or earn gifts to get more.`, 402);
    }
    const u = await client.query("UPDATE users SET premium_until = GREATEST(now(), COALESCE(premium_until, now())) + make_interval(days => $2) WHERE id = $1 RETURNING premium_until", [me.id, 30 * months]);
    await client.query("COMMIT");
    return json({ premium: true, until: u.rows[0].premium_until, coins: r.rows[0].coins });
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
