import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";

type P = { id: string; username: string; displayName: string; avatarV: number; verified: boolean };
const person = (r: Record<string, unknown>): P => ({ id: r.id as string, username: r.username as string, displayName: r.display_name as string, avatarV: r.avatar_v as number, verified: !!r.verified });

// People I follow, and people who follow me.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const [a, b] = await Promise.all([
    pool.query("SELECT u.id, u.username, u.display_name, u.avatar_v, u.verified FROM follows f JOIN users u ON u.id = f.followee_id WHERE f.follower_id = $1 ORDER BY f.created_at DESC", [me.id]),
    pool.query("SELECT u.id, u.username, u.display_name, u.avatar_v, u.verified FROM follows f JOIN users u ON u.id = f.follower_id WHERE f.followee_id = $1 ORDER BY f.created_at DESC", [me.id]),
  ]);
  return json({ following: a.rows.map(person), followers: b.rows.map(person) });
}
