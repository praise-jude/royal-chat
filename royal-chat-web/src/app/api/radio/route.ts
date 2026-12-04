import { fail, getUser, json } from "@/server/auth";
import { heartbeat, listeners, nowPlaying, queueView } from "@/server/radio";

// What Royal Radio is playing, how far into the song it is, who asked for what is next, and how many are listening.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const listening = new URL(req.url).searchParams.get("listening") === "1";
  if (listening) heartbeat(me.id);
  const now = await nowPlaying();
  return json({
    now: now ? { ...now.track, startedAt: now.startedAt, positionMs: now.positionMs } : null,
    queue: (await queueView()).map((q) => ({ id: q.track.id, title: q.track.title, artist: q.track.artist, by: q.by })),
    listeners: listeners(),
    serverTime: Date.now(),
  });
}
