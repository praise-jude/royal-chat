import { createHmac, randomUUID } from "node:crypto";

// In-memory call signaling (single server process). A call lives only while it is ringing or in progress.
export type Signal = { n: number; to: string; data: unknown };
export type Call = {
  id: string;
  convId: string;
  caller: { id: string; name: string };
  callee: { id: string; name: string };
  video: boolean;
  state: "ringing" | "active" | "ended";
  reason?: "declined" | "missed" | "ended" | "failed";
  createdAt: number;
  answeredAt?: number;
  signals: Signal[];
  seq: number;
  summarized?: boolean;
  seen?: Record<string, number>; // when each person's app last checked in during the call
};

const g = globalThis as unknown as { __calls?: Map<string, Call> };
const calls = (g.__calls ??= new Map<string, Call>());
const RING_MS = 45_000;

/** Applies ring timeouts and forgets calls that ended a while ago. */
function sweep() {
  const now = Date.now();
  for (const c of calls.values()) {
    if (c.state === "ringing" && now - c.createdAt > RING_MS) {
      c.state = "ended";
      c.reason = "missed";
    }
    // A call that nobody is looking at any more (both closed their browsers, lost signal...) must not block new calls forever.
    if (c.state === "active") {
      const since = c.answeredAt ?? c.createdAt;
      const quiet = (id: string) => now - (c.seen?.[id] ?? since) > 45_000;
      if (quiet(c.caller.id) || quiet(c.callee.id)) {
        c.state = "ended";
        c.reason = "failed";
      }
    }
    if (c.state === "ended" && now - c.createdAt > 10 * 60_000) calls.delete(c.id);
  }
}

export function createCall(c: Omit<Call, "id" | "state" | "createdAt" | "signals" | "seq">): Call | null {
  sweep();
  for (const x of calls.values()) {
    if (x.state !== "ended" && [x.caller.id, x.callee.id].some((u) => u === c.caller.id || u === c.callee.id)) return null; // busy
  }
  const call: Call = { ...c, id: randomUUID(), state: "ringing", createdAt: Date.now(), signals: [], seq: 0 };
  calls.set(call.id, call);
  return call;
}

export function getCall(id: string, userId: string): Call | null {
  sweep();
  const c = calls.get(id);
  return c && (c.caller.id === userId || c.callee.id === userId) ? c : null;
}

/** The newest call involving the user that is still live (or ended within the last 20 seconds, so clients learn it ended). */
export function currentCall(userId: string): Call | null {
  sweep();
  let best: Call | null = null;
  for (const c of calls.values()) {
    if (c.caller.id !== userId && c.callee.id !== userId) continue;
    if (c.state === "ended" && Date.now() - c.createdAt > 20_000 + (c.answeredAt ? Date.now() - c.answeredAt : 0)) continue;
    if (!best || c.createdAt > best.createdAt) best = c;
  }
  if (best?.state === "active") (best.seen ??= {})[userId] = Date.now();
  return best;
}

export function pushSignal(c: Call, to: string, data: unknown) {
  c.signals.push({ n: ++c.seq, to, data });
  if (c.signals.length > 300) c.signals.shift();
}

export function endCall(c: Call, reason: NonNullable<Call["reason"]>) {
  if (c.state === "ended") return;
  c.state = "ended";
  c.reason = reason;
}

/** ICE servers: public STUN always; TURN relay when configured (TURN_URLS, TURN_USER, TURN_PASS). */
type Ice = { urls: string | string[]; username?: string; credential?: string };
const gi = globalThis as unknown as { __ice?: { at: number; servers: Ice[]; loading: Promise<void> | null } };
const iceCache = (gi.__ice ??= { at: 0, servers: [], loading: null });

/** Fetches short-lived relay (TURN) logins from Twilio. Never throws; keeps the old ones if Twilio is slow. */
function loadRelays(): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return Promise.resolve();
  if (iceCache.loading) return iceCache.loading;
  iceCache.loading = (async () => {
    try {
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Tokens.json`, {
        method: "POST",
        headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64") },
        body: new URLSearchParams({ Ttl: "86400" }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const d = (await res.json()) as { ice_servers?: { urls?: string; url?: string; username?: string; credential?: string }[] };
        const turn = (d.ice_servers ?? []).map((i) => ({ urls: i.urls ?? i.url ?? "", username: i.username, credential: i.credential })).filter((i) => i.urls);
        if (turn.length) {
          iceCache.servers = turn;
          iceCache.at = Date.now();
        }
      }
    } catch {
      /* keep what we have */
    } finally {
      iceCache.loading = null;
    }
  })();
  return iceCache.loading;
}
void loadRelays(); // warm up when the server starts

/** Logins for our own relay (coturn on this server): made from a shared secret, valid for a day. */
function ownRelay(): Ice[] {
  const host = process.env.TURN_HOST;
  const secret = process.env.TURN_SECRET;
  if (!host || !secret) return [];
  const username = `${Math.floor(Date.now() / 1000) + 86400}:rc`;
  const credential = createHmac("sha1", secret).update(username).digest("base64");
  return [{ urls: [`turn:${host}:3478?transport=udp`, `turn:${host}:3478?transport=tcp`], username, credential }];
}

/** ICE servers for a call. Voice uses our own relay first; video (calls, lives) uses Twilio's, which is closer to our members.
 *  Both hand out relay (TURN) logins so calls connect across phone networks and strict firewalls.
 *  Answers instantly from the cache and renews it in the background, so starting or answering a call never waits on Twilio. */
export async function iceServers(video = false): Promise<Ice[]> {
  const servers: Ice[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  const urls = process.env.TURN_URLS?.split(",").map((s) => s.trim()).filter(Boolean);
  if (urls?.length && process.env.TURN_USER && process.env.TURN_PASS) servers.push({ urls, username: process.env.TURN_USER, credential: process.env.TURN_PASS });
  const twilio: Ice[] = [];
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    if (!iceCache.servers.length) await loadRelays();
    else if (Date.now() - iceCache.at > 6 * 3600_000) void loadRelays();
    twilio.push(...iceCache.servers);
  }
  // For video with Twilio available, ours is the backup: offered over TCP only, which devices rank below Twilio's UDP.
  const own = ownRelay();
  servers.push(...(video && twilio.length ? own.map((o) => ({ ...o, urls: [o.urls].flat().filter((u) => u.endsWith("transport=tcp")) })) : own));
  servers.push(...twilio);
  return servers;
}

/** How many calls are ringing or in progress right now (for the admin dashboard; never exposes who is talking). */
export function activeCallCount(): number {
  sweep();
  let n = 0;
  for (const c of calls.values()) if (c.state !== "ended") n++;
  return n;
}
