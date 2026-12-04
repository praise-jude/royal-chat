import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { INVITE_CAP, INVITE_REWARD } from "@/server/gifts";

// My invite link and how many friends joined with it.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const n = (await pool.query("SELECT count(*)::int AS n FROM users WHERE invited_by = $1", [me.id])).rows[0].n;
  return json({ code: me.username, link: `https://royalchat.royalmancloud.com/welcome?ref=${encodeURIComponent(me.username)}`, invited: n, earned: Math.min(n, INVITE_CAP) * INVITE_REWARD, reward: INVITE_REWARD, cap: INVITE_CAP });
}
