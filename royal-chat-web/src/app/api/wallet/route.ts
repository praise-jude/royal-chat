import { fail, getUser, json } from "@/server/auth";
import { DAILY_COINS, GIFTS, wallet } from "@/server/gifts";

export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  return json({ ...(await wallet(me.id)), dailyCoins: DAILY_COINS, gifts: GIFTS });
}
