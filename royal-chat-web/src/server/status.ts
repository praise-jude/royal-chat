// Who can see a status: me, people I chat with, my friends, and people I follow (never anyone who blocked me or I blocked).
// $1 is always the viewer's user id.
export const CAN_SEE = `(
  (s.user_id = $1 OR
   s.user_id IN (SELECT CASE WHEN user_a = $1 THEN user_b ELSE user_a END FROM conversations WHERE user_a = $1 OR user_b = $1) OR
   s.user_id IN (SELECT CASE WHEN from_user = $1 THEN to_user ELSE from_user END FROM friend_requests WHERE status = 'accepted' AND (from_user = $1 OR to_user = $1)) OR
   s.user_id IN (SELECT followee_id FROM follows WHERE follower_id = $1))
  AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = $1 AND b.blocked_id = s.user_id) OR (b.user_id = s.user_id AND b.blocked_id = $1))
)`;

export const BACKGROUNDS = ["sunset", "ocean", "violet", "forest", "rose", "gold", "night", "aurora"] as const;
