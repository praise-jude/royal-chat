import { pool } from "@/server/db";

// Royal Radio: one shared "now playing" song for everyone. Each listener starts at the same position in the song,
// so people really hear the same music at the same moment. When a song ends, the next requested song plays,
// or a random one from the library if nobody asked for anything. State lives in memory (it restarts with the server).
export type Track = { id: string; title: string; artist: string; durationMs: number; uploader: string; uploaderId: string; plays: number };
type Now = { track: Track; startedAt: number };
type Req = { trackId: string; by: string; byId: string };

const g = globalThis as unknown as { __radio?: { now: Now | null; queue: Req[]; seen: Map<string, number>; last: string | null; busy: Promise<void> | null } };
const R: NonNullable<typeof g.__radio> = (g.__radio ??= { now: null, queue: [], seen: new Map(), last: null, busy: null });

const SELECT = `SELECT t.id, t.title, t.artist, t.duration_ms, t.plays, u.display_name AS uploader, u.id AS uploader_id
                FROM music_tracks t JOIN users u ON u.id = t.uploader_id`;
const toTrack = (r: Record<string, unknown>): Track => ({ id: r.id as string, title: r.title as string, artist: r.artist as string, durationMs: r.duration_ms as number, plays: r.plays as number, uploader: r.uploader as string, uploaderId: r.uploader_id as string });

export async function trackById(id: string): Promise<Track | null> {
  const r = (await pool.query(`${SELECT} WHERE t.id = $1 AND NOT t.hidden`, [id])).rows[0];
  return r ? toTrack(r) : null;
}

async function advance() {
  let next: Track | null = null;
  while (R.queue.length && !next) next = await trackById(R.queue.shift()!.trackId);
  if (!next) {
    const rows = (await pool.query(`${SELECT} WHERE NOT t.hidden AND t.id::text <> COALESCE($1, '') ORDER BY random() LIMIT 1`, [R.last])).rows;
    const any = rows[0] ?? (await pool.query(`${SELECT} WHERE NOT t.hidden ORDER BY random() LIMIT 1`)).rows[0];
    next = any ? toTrack(any) : null;
  }
  R.now = next ? { track: next, startedAt: Date.now() } : null;
  if (next) {
    R.last = next.id;
    void pool.query("UPDATE music_tracks SET plays = plays + 1 WHERE id = $1", [next.id]).catch(() => {});
  }
}

/** What is playing right now, moving on to the next song first if the current one has finished. */
export async function nowPlaying(): Promise<{ track: Track; startedAt: number; positionMs: number } | null> {
  const over = !R.now || Date.now() >= R.now.startedAt + R.now.track.durationMs;
  if (over) {
    R.busy ??= advance().finally(() => (R.busy = null));
    await R.busy;
  }
  return R.now ? { track: R.now.track, startedAt: R.now.startedAt, positionMs: Math.max(0, Date.now() - R.now.startedAt) } : null;
}

export async function queueView(): Promise<{ track: Track; by: string }[]> {
  const out: { track: Track; by: string }[] = [];
  for (const q of R.queue) {
    const t = await trackById(q.trackId);
    if (t) out.push({ track: t, by: q.by });
  }
  return out;
}

export const heartbeat = (userId: string) => R.seen.set(userId, Date.now());
export function listeners(): number {
  const cut = Date.now() - 30_000;
  for (const [u, t] of R.seen) if (t < cut) R.seen.delete(u);
  return R.seen.size;
}

/** Ask for a song to play next. Returns an error message, or null when it was added. */
export function request(trackId: string, userId: string, userName: string): string | null {
  if (R.queue.some((q) => q.trackId === trackId) || R.now?.track.id === trackId) return "That song is already playing or in the queue.";
  if (R.queue.length >= 20) return "The queue is full (20 songs). Try again after a few songs play.";
  if (R.queue.filter((q) => q.byId === userId).length >= 3) return "You already have 3 songs waiting. Wait for one to play first.";
  R.queue.push({ trackId, by: userName, byId: userId });
  return null;
}

export const skip = () => {
  if (R.now) R.now.startedAt = Date.now() - R.now.track.durationMs - 1;
};
export const dropFromQueue = (trackId: string) => {
  R.queue = R.queue.filter((q) => q.trackId !== trackId);
  if (R.now?.track.id === trackId) skip();
};
