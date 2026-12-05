import { randomUUID } from "node:crypto";
import { pool } from "./db";

// Live rooms are kept in memory (they only exist while someone is streaming). The host sends video straight to each
// viewer over WebRTC, so a room is limited to a handful of viewers until a media server is added.
export const MAX_VIEWERS = 8;
export const MAX_GUESTS = 3;

export type LiveChat = { n: number; kind: "chat" | "gift" | "join" | "follow" | "sfx"; user: string; name: string; text: string; emoji?: string; qty?: number; at: number };
/** What the host allows in this live (everything on by default). */
export type LiveSettings = { pack: string; comments: boolean; reactions: boolean; gifts: boolean; guestInvites: boolean; slowSec: number; maxViewers: number; welcome: string; outro: string };
export const DEFAULT_SETTINGS: LiveSettings = { pack: "", comments: true, reactions: true, gifts: true, guestInvites: true, slowSec: 0, maxViewers: 8, welcome: "", outro: "" };
type Signal = { n: number; from: string; to: string; data: unknown };
export type Live = {
  id: string;
  host: { id: string; name: string };
  title: string;
  description: string;
  visibility: "public" | "followers" | "private";
  invitedWatchers: Set<string>;
  peak: number;
  total: number;
  startedAt: number;
  hostSeen: number;
  viewers: Map<string, { name: string; seen: number }>;
  chat: LiveChat[];
  signals: Signal[];
  n: number;
  sn: number;
  coins: number;
  guests: { id: string; name: string }[]; // up to MAX_GUESTS people on stage with the host
  invites: Map<string, number>;
  raised: Set<string>;
  kicked: Set<string>;
  recording: boolean;
  settings: LiveSettings;
  mods: Set<string>; // viewers the host trusts to remove and mute people
  muted: Set<string>; // viewers who may not write in this live's chat
  pinned: string;
  chatSeen: Map<string, number>;
  sfxAt: number;
  music: { id: string; title: string; durationMs: number; startedAt: number } | null;
  likes: number;
  likeSeen: Map<string, number>;
  gifters: Map<string, { name: string; coins: number }>;
  ended: boolean;
};

const g = globalThis as unknown as { __lives?: Map<string, Live> };
const lives = (g.__lives ??= new Map<string, Live>());

/** Writes the final numbers for a broadcast to the database (used by the admin dashboard totals). */
function record(l: Live, by: "host" | "admin" | "timeout") {
  void pool.query("UPDATE live_sessions SET ended_at = now(), peak_viewers = $2, total_viewers = $3, ended_by = $4 WHERE id = $1 AND ended_at IS NULL", [l.id, l.peak, l.total, by]).catch(() => {});
}

export function sweep() {
  const now = Date.now();
  for (const [id, l] of lives) {
    if (now - l.hostSeen > 25_000) {
      l.ended = true;
      lives.delete(id);
      record(l, "timeout");
      continue;
    }
    for (const [v, s] of l.viewers)
      if (now - s.seen > 20_000) {
        l.viewers.delete(v);
        l.raised.delete(v);
        l.guests = l.guests.filter((x) => x.id !== v);
      }
  }
}

export const activeLives = () => (sweep(), [...lives.values()].filter((l) => !l.ended));
export const getLive = (id: string) => (sweep(), lives.get(id) ?? null);

export function startLive(host: { id: string; name: string }, title: string, opts: { description?: string; visibility?: "public" | "followers" | "private" } = {}): Live {
  for (const l of lives.values()) if (l.host.id === host.id) endLive(l.id);
  const l: Live = { id: randomUUID(), host, title, description: opts.description ?? "", visibility: opts.visibility ?? "public", invitedWatchers: new Set(), peak: 0, total: 0, startedAt: Date.now(), hostSeen: Date.now(), viewers: new Map(), chat: [], signals: [], n: 0, sn: 0, coins: 0, guests: [], invites: new Map(), raised: new Set(), kicked: new Set(), recording: false, settings: { ...DEFAULT_SETTINGS }, mods: new Set(), muted: new Set(), pinned: "", chatSeen: new Map(), sfxAt: 0, music: null, likes: 0, likeSeen: new Map(), gifters: new Map(), ended: false };
  lives.set(l.id, l);
  void pool.query("INSERT INTO live_sessions (id, host_id, title, description, visibility) VALUES ($1, $2, $3, $4, $5)", [l.id, host.id, title, l.description || null, l.visibility]).catch(() => {});
  return l;
}

/** The host's goodbye message, kept for a couple of minutes so viewers still see it after the live closes. */
const outros = (g as unknown as { __outros?: Map<string, { outro: string; at: number }> }).__outros ?? new Map<string, { outro: string; at: number }>();
(g as unknown as { __outros?: typeof outros }).__outros = outros;
export function endedInfo(id: string) {
  for (const [k, v] of outros) if (Date.now() - v.at > 120_000) outros.delete(k);
  return outros.get(id) ?? null;
}

export function endLive(id: string, by: "host" | "admin" = "host") {
  const l = lives.get(id);
  if (l) {
    if (l.settings.outro) outros.set(id, { outro: l.settings.outro, at: Date.now() });
    l.ended = true;
    lives.delete(id);
    record(l, by);
  }
}

/** Can this person watch? Public: anyone. Followers-only: people who follow the host. Private: only people the host invited. */
export async function canWatch(l: Live, userId: string): Promise<boolean> {
  if (l.host.id === userId || l.visibility === "public") return true;
  if (l.visibility === "private") return l.invitedWatchers.has(userId);
  return !!(await pool.query("SELECT 1 FROM follows WHERE follower_id = $1 AND followee_id = $2", [userId, l.host.id])).rowCount;
}

export function addChat(l: Live, e: Omit<LiveChat, "n" | "at">) {
  l.chat.push({ ...e, n: ++l.n, at: Date.now() });
  if (l.chat.length > 200) l.chat.splice(0, l.chat.length - 200);
}

export function addSignal(l: Live, from: string, to: string, data: unknown) {
  l.signals.push({ n: ++l.sn, from, to, data });
  if (l.signals.length > 600) l.signals.splice(0, l.signals.length - 600);
}
