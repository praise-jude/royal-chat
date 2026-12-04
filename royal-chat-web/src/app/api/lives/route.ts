import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";
import { moderate } from "@/server/moderation";
import { notifyUsers } from "@/server/notify";
import { activeLives, startLive } from "@/server/lives";

// Who is live right now. Optional ?q= searches titles and names; ?filter= friends | following | popular.
// Followers-only lives only show to followers, and private lives only to people the host invited.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 60);
  const filter = url.searchParams.get("filter") ?? "";
  const [fol, fr] = await Promise.all([
    pool.query("SELECT followee_id AS id FROM follows WHERE follower_id = $1", [me.id]),
    pool.query("SELECT CASE WHEN from_user = $1 THEN to_user ELSE from_user END AS id FROM friend_requests WHERE status = 'accepted' AND (from_user = $1 OR to_user = $1)", [me.id]),
  ]);
  const following = new Set(fol.rows.map((r) => r.id as string));
  const friends = new Set(fr.rows.map((r) => r.id as string));
  let lives = activeLives().filter((l) => l.host.id === me.id || l.visibility === "public" || (l.visibility === "followers" && following.has(l.host.id)) || (l.visibility === "private" && l.invitedWatchers.has(me.id)));
  if (q) lives = lives.filter((l) => l.title.toLowerCase().includes(q) || l.host.name.toLowerCase().includes(q));
  if (filter === "friends") lives = lives.filter((l) => friends.has(l.host.id));
  if (filter === "following") lives = lives.filter((l) => following.has(l.host.id));
  const hosts = lives.length ? (await pool.query("SELECT id, avatar_v, verified FROM users WHERE id = ANY($1)", [lives.map((l) => l.host.id)])).rows : [];
  // Recommended order: people I follow, then friends, then the busiest lives.
  const score = (l: (typeof lives)[number]) => (following.has(l.host.id) ? 1000 : 0) + (friends.has(l.host.id) ? 500 : 0) + l.viewers.size * 10 + l.likes / 20;
  return json({
    lives: lives
      .sort((a, b) => (filter === "popular" ? b.viewers.size + b.likes / 20 - (a.viewers.size + a.likes / 20) : score(b) - score(a)))
      .map((l) => {
        const h = hosts.find((x) => x.id === l.host.id);
        return { id: l.id, title: l.title, description: l.description, visibility: l.visibility, host: { id: l.host.id, name: l.host.name, avatarV: h?.avatar_v ?? 0, verified: !!h?.verified }, viewers: l.viewers.size, startedAt: l.startedAt, mine: l.host.id === me.id, following: following.has(l.host.id), friend: friends.has(l.host.id) };
      }),
  });
}

// Start a live. One at a time per person.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const ge = await gateError(me.id, "live");
  if (ge) return fail(ge, 403);
  if (tooMany(`golive:${me.id}`, 30)) return fail("Too many tries. Wait a few minutes.", 429);
  const b = await readJson(req);
  const title = String(b?.title ?? "").trim().slice(0, 80) || `${me.displayName.split(" ")[0]}'s live`;
  const description = String(b?.description ?? "").trim().slice(0, 300);
  const visibility = b?.visibility === "followers" || b?.visibility === "private" ? (b.visibility as "followers" | "private") : "public";
  const l = startLive({ id: me.id, name: me.displayName }, title, { description, visibility });
  void moderate(me.id, "live", title, { ref: `${l.id}:title` });
  if (description) void moderate(me.id, "live", description, { ref: `${l.id}:description` });
  // Followers hear about public and followers-only lives. A private live tells nobody until the host invites someone.
  if (visibility !== "private") {
    const followers = (await pool.query("SELECT follower_id FROM follows WHERE followee_id = $1", [me.id])).rows.map((r) => r.follower_id as string);
    if (followers.length) void notifyUsers(followers, `${me.displayName} is live`, l.title, "", false).catch(() => {});
  }
  return json({ id: l.id }, 201);
}
