import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { isOnline } from "@/server/typing";

// My contacts: everyone I chat with one-to-one, my friends and people I follow, A to Z.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.avatar_v, u.verified, u.about, u.last_seen, u.show_last_seen, (u.show_birthday AND to_char(u.birthday, 'MM-DD') = to_char(now() AT TIME ZONE 'utc', 'MM-DD')) AS bday_today,
            bool_or(src = 'chat') AS chat, bool_or(src = 'friend') AS friend, bool_or(src = 'follow') AS follow
     FROM (
       SELECT CASE WHEN user_a = $1 THEN user_b ELSE user_a END AS uid, 'chat' AS src FROM conversations WHERE kind = 'direct' AND (user_a = $1 OR user_b = $1)
       UNION ALL SELECT CASE WHEN from_user = $1 THEN to_user ELSE from_user END, 'friend' FROM friend_requests WHERE status = 'accepted' AND (from_user = $1 OR to_user = $1)
       UNION ALL SELECT followee_id, 'follow' FROM follows WHERE follower_id = $1
     ) x JOIN users u ON u.id = x.uid
     WHERE NOT u.suspended AND NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.user_id = $1 AND k.blocked_id = u.id) OR (k.user_id = u.id AND k.blocked_id = $1))
     GROUP BY u.id ORDER BY lower(u.display_name)`,
    [me.id],
  );
  return json({
    contacts: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, avatarV: r.avatar_v, verified: r.verified, about: r.about ?? "", online: r.show_last_seen && isOnline(r.last_seen), birthdayToday: !!r.bday_today, friend: r.friend, following: r.follow })),
  });
}
