import { pool } from "./db";

// Virtual gifts. Coins are in-app only (no cash value); everyone starts with 100 and can claim a few free coins every day.
export const GIFTS = [
  { id: "heart", name: "Heart", emoji: "💖", cost: 5 },
  { id: "rose", name: "Rose", emoji: "🌹", cost: 10 },
  { id: "tulip", name: "Tulip", emoji: "🌷", cost: 10 },
  { id: "blossom", name: "Cherry blossom", emoji: "🌸", cost: 12 },
  { id: "hibiscus", name: "Hibiscus", emoji: "🌺", cost: 12 },
  { id: "daisy", name: "Daisy", emoji: "🌼", cost: 12 },
  { id: "sunflower", name: "Sunflower", emoji: "🌻", cost: 15 },
  { id: "lotus", name: "Lotus", emoji: "🪷", cost: 18 },
  { id: "balloon", name: "Balloon", emoji: "🎈", cost: 15 },
  { id: "party", name: "Party popper", emoji: "🎉", cost: 18 },
  { id: "star", name: "Star", emoji: "🌟", cost: 20 },
  { id: "bouquet", name: "Bouquet", emoji: "💐", cost: 30 },
  { id: "cake", name: "Cake", emoji: "🎂", cost: 35 },
  { id: "teddy", name: "Teddy bear", emoji: "🧸", cost: 40 },
  { id: "fire", name: "Fire", emoji: "🔥", cost: 50 },
  { id: "unicorn", name: "Unicorn", emoji: "🦄", cost: 80 },
  { id: "diamond", name: "Diamond", emoji: "💎", cost: 100 },
  { id: "trophy", name: "Trophy", emoji: "🏆", cost: 120 },
  { id: "rocket", name: "Rocket", emoji: "🚀", cost: 150 },
  { id: "ring", name: "Ring", emoji: "💍", cost: 180 },
  { id: "crown", name: "Crown", emoji: "👑", cost: 200 },
  { id: "lion", name: "Lion", emoji: "🦁", cost: 300 },
  { id: "car", name: "Sports car", emoji: "🏎️", cost: 400 },
  { id: "castle", name: "Castle", emoji: "🏰", cost: 500 },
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

/** Adds coins to someone's wallet (invite rewards, admin grants). */
export async function grantCoins(userId: string, n: number) {
  await pool.query("INSERT INTO wallets (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [userId]);
  await pool.query("UPDATE wallets SET coins = coins + $2 WHERE user_id = $1", [userId, n]);
}

export const INVITE_REWARD = 25;
export const INVITE_CAP = 20;

/** When someone signs up through an invite link: both get coins (the inviter up to INVITE_CAP friends). */
export async function rewardInvite(newUserId: string, refUsername: string) {
  const inviter = (await pool.query("SELECT id FROM users WHERE username = $1 AND id <> $2", [refUsername.trim().toLowerCase(), newUserId])).rows[0];
  if (!inviter) return;
  await pool.query("UPDATE users SET invited_by = $2 WHERE id = $1 AND invited_by IS NULL", [newUserId, inviter.id]);
  const n = (await pool.query("SELECT count(*)::int AS n FROM users WHERE invited_by = $1", [inviter.id])).rows[0].n;
  await grantCoins(newUserId, INVITE_REWARD);
  if (n <= INVITE_CAP) await grantCoins(inviter.id, INVITE_REWARD);
}
