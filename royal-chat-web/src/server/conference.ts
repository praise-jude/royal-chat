import { pool } from "./db";
import { isBlocked, UUID } from "./conv";
import { DEFAULTS } from "./settings";

/** Of these people, the ones I am allowed to ring: they exist, nobody blocked anybody, and their call privacy permits it. */
export async function callable(meId: string, ids: string[], video: boolean): Promise<{ id: string; name: string }[]> {
  const list = [...new Set(ids)].filter((u) => UUID.test(u) && u !== meId).slice(0, 12);
  if (!list.length) return [];
  const { rows } = await pool.query(
    `SELECT u.id, u.display_name, u.settings,
            EXISTS (SELECT 1 FROM friend_requests f WHERE f.status = 'accepted' AND ((f.from_user = u.id AND f.to_user = $2) OR (f.from_user = $2 AND f.to_user = u.id))) AS friend
       FROM users u WHERE u.id = ANY($1) AND NOT u.suspended`,
    [list, meId],
  );
  const out: { id: string; name: string }[] = [];
  for (const r of rows) {
    const s = { ...DEFAULTS, ...(r.settings ?? {}) };
    if (s.callsFrom === "nobody" || (s.callsFrom === "friends" && !r.friend) || (video && s.videoCalls === false)) continue;
    if (await isBlocked(meId, r.id)) continue;
    out.push({ id: r.id as string, name: r.display_name as string });
  }
  return out;
}
