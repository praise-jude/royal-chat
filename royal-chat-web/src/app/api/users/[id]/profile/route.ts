import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID, isBlocked } from "@/server/conv";
import { GIFTS } from "@/server/gifts";
import { activeLives } from "@/server/lives";

// A member's public profile: photo, about, gallery, song and the gifts they've received.
export async function GET(req: Request, ctx: RouteContext<"/api/users/[id]/profile">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const u = (await pool.query("SELECT id, username, display_name, about, avatar_v, verified, gender, show_birthday, premium_until, to_char(birthday, 'MM-DD') AS bday, to_char(birthday, 'YYYY-MM-DD') AS bfull FROM users WHERE id = $1", [id])).rows[0];
  if (!u) return fail("Not found.", 404);
  const [photos, music, gifts] = await Promise.all([
    pool.query("SELECT id, caption FROM profile_photos WHERE user_id = $1 ORDER BY created_at DESC LIMIT 12", [id]),
    pool.query("SELECT title FROM profile_music WHERE user_id = $1", [id]),
    pool.query("SELECT gift, sum(qty)::int AS n FROM gift_log WHERE to_user = $1 GROUP BY gift", [id]),
  ]);
  const byGift = new Map(gifts.rows.map((r) => [r.gift as string, r.n as number]));
  const fr = (await pool.query("SELECT from_user, status FROM friend_requests WHERE (from_user = $1 AND to_user = $2) OR (from_user = $2 AND to_user = $1)", [me.id, id])).rows[0];
  const friend = !fr ? "none" : fr.status === "accepted" ? "friends" : fr.from_user === me.id ? "sent" : "received";
  const [fc, ic] = await Promise.all([
    pool.query("SELECT count(*)::int AS n FROM follows WHERE followee_id = $1", [id]),
    pool.query("SELECT EXISTS (SELECT 1 FROM follows WHERE follower_id = $1 AND followee_id = $2) AS yes, (SELECT count(*)::int FROM follows WHERE follower_id = $2) AS following", [me.id, id]),
  ]);
  const live = activeLives().find((l) => l.host.id === id);
  return json({
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    about: u.about ?? "",
    avatarV: u.avatar_v,
    verified: u.verified,
    premium: !!u.premium_until && new Date(u.premium_until).getTime() > Date.now(),
    gender: u.gender ?? "",
    birthday: u.bday && (u.show_birthday || u.id === me.id) ? u.bday : "",
    birthdayToday: !!u.bday && u.show_birthday && u.bday === new Date().toISOString().slice(5, 10),
    me: u.id === me.id,
    blocked: me.id !== id && (await isBlocked(me.id, id)),
    gallery: photos.rows.map((p) => ({ id: p.id, caption: p.caption ?? "" })),
    music: music.rows[0] ? { title: music.rows[0].title } : null,
    gifts: GIFTS.filter((g) => byGift.has(g.id)).map((g) => ({ id: g.id, emoji: g.emoji, name: g.name, count: byGift.get(g.id)! })),
    friend,
    followers: fc.rows[0].n,
    following: ic.rows[0].following,
    iFollow: ic.rows[0].yes,
    liveId: live?.id ?? null,
  });
}
