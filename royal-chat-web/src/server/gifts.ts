import { pool } from "./db";

// Virtual gifts. Coins are in-app only (no cash value); everyone starts with 100 and can claim a few free coins every day.
export const GIFTS = [
  { id: "heart", name: "Heart", emoji: "💖", cost: 5 },
  { id: "rose", name: "Rose", emoji: "🌹", cost: 10 },
  { id: "sunflower", name: "Sunflower", emoji: "🌻", cost: 15 },
  { id: "star", name: "Star", emoji: "🌟", cost: 20 },
  { id: "bouquet", name: "Bouquet", emoji: "💐", cost: 30 },
  { id: "teddy", name: "Teddy bear", emoji: "🧸", cost: 40 },
  { id: "diamond", name: "Diamond", emoji: "💎", cost: 100 },
  { id: "trophy", name: "Trophy", emoji: "🏆", cost: 120 },
  { id: "rocket", name: "Rocket", emoji: "🚀", cost: 150 },
  { id: "crown", name: "Crown", emoji: "👑", cost: 200 },
] as const;
export const DAILY_COINS = 25;
export const giftById = (id: string) => GIFTS.find((g) => g.id === id);

export async function wallet(userId: string) {
  await pool.query("INSERT INTO wallets (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [userId]);
  const r = (await pool.query("SELECT coins, (last_daily IS DISTINCT FROM (now() AT TIME ZONE 'utc')::date) AS can_claim FROM wallets WHERE user_id = $1", [userId])).rows[0];
  return { coins: r.coins as number, canClaim: r.can_claim as boolean };
}

/** Takes the coins from the sender and records the gift. Returns the new balance, or null when the sender can't afford it. */
export async function spendOnGift(from: string, to: string, gift: { id: string; cost: number }, qty: number, context: string): Promise<number | null> {
  await wallet(from);
  const total = gift.cost * qty;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query("UPDATE wallets SET coins = coins - $2 WHERE user_id = $1 AND coins >= $2 RETURNING coins", [from, total]);
    if (!r.rowCount) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query("INSERT INTO gift_log (from_user, to_user, gift, qty, coins, context) VALUES ($1, $2, $3, $4, $5, $6)", [from, to, gift.id, qty, total, context]);
    await client.query("COMMIT");
    return r.rows[0].coins as number;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
