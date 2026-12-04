import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID, isBlocked } from "@/server/conv";
import { notifyUsers } from "@/server/notify";

type Person = { id: string; username: string; displayName: string; avatarV: number; verified: boolean };
const person = (r: Record<string, unknown>): Person => ({ id: r.id as string, username: r.username as string, displayName: r.display_name as string, avatarV: r.avatar_v as number, verified: !!r.verified });

// My friends, requests waiting for me, and requests I sent.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  // Requests waiting for me show who SENT them; requests I sent show who I asked.
  const q = (where: string, other: "f.from_user" | "f.to_user") =>
    pool.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_v, u.verified FROM friend_requests f
       JOIN users u ON u.id = ${other} WHERE ${where} ORDER BY f.created_at DESC`,
      [me.id],
    );
  const [incoming, outgoing, friends] = await Promise.all([
    q("f.to_user = $1 AND f.status = 'pending'", "f.from_user"),
    q("f.from_user = $1 AND f.status = 'pending'", "f.to_user"),
    pool.query(
      `SELECT u.id, u.username, u.display_name, u.avatar_v, u.verified FROM friend_requests f
       JOIN users u ON u.id = CASE WHEN f.from_user = $1 THEN f.to_user ELSE f.from_user END
       WHERE f.status = 'accepted' AND (f.from_user = $1 OR f.to_user = $1) ORDER BY u.display_name`,
      [me.id],
    ),
  ]);
  return json({ incoming: incoming.rows.map(person), outgoing: outgoing.rows.map(person), friends: friends.rows.map(person) });
}

// Send a friend request. If they already asked me, that counts as accepting.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`friendreq:${me.id}`, 40)) return fail("Too many requests. Try again later.", 429);
  const to = String((await readJson(req))?.toUserId ?? "");
  if (!UUID.test(to) || to === me.id) return fail("Pick someone else.");
  if (!(await pool.query("SELECT 1 FROM users WHERE id = $1", [to])).rowCount) return fail("No such user.", 404);
  if (await isBlocked(me.id, to)) return fail("You can't send a request to this person.", 403);
  const back = await pool.query("UPDATE friend_requests SET status = 'accepted' WHERE from_user = $1 AND to_user = $2 RETURNING 1", [to, me.id]);
  if (back.rowCount) return json({ status: "friends" });
  const ins = await pool.query("INSERT INTO friend_requests (from_user, to_user) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1", [me.id, to]);
  if (ins.rowCount) void notifyUsers([to], "New friend request", `${me.displayName} wants to be your friend`, "", false).catch(() => {});
  return json({ status: "sent" }, 201);
}
