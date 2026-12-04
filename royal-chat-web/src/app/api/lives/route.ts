import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { gateError } from "@/server/gates";
import { pool } from "@/server/db";
import { moderate } from "@/server/moderation";
import { notifyUsers } from "@/server/notify";
import { activeLives, startLive } from "@/server/lives";

// Who is live right now.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const lives = activeLives();
  const hosts = lives.length ? (await pool.query("SELECT id, avatar_v, verified FROM users WHERE id = ANY($1)", [lives.map((l) => l.host.id)])).rows : [];
  return json({
    lives: lives
      .sort((a, b) => b.viewers.size - a.viewers.size)
      .map((l) => {
        const h = hosts.find((x) => x.id === l.host.id);
        return { id: l.id, title: l.title, host: { id: l.host.id, name: l.host.name, avatarV: h?.avatar_v ?? 0, verified: !!h?.verified }, viewers: l.viewers.size, startedAt: l.startedAt, mine: l.host.id === me.id };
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
  const title = String((await readJson(req))?.title ?? "").trim().slice(0, 80) || `${me.displayName.split(" ")[0]}'s live`;
  const l = startLive({ id: me.id, name: me.displayName }, title);
  void moderate(me.id, "live", title, { ref: `${l.id}:title` });
  const followers = (await pool.query("SELECT follower_id FROM follows WHERE followee_id = $1", [me.id])).rows.map((r) => r.follower_id as string);
  if (followers.length) void notifyUsers(followers, `${me.displayName} is live`, l.title, "", false).catch(() => {});
  return json({ id: l.id }, 201);
}
