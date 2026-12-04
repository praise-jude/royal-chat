import { randomUUID } from "node:crypto";

// Live rooms are kept in memory (they only exist while someone is streaming). The host sends video straight to each
// viewer over WebRTC, so a room is limited to a handful of viewers until a media server is added.
export const MAX_VIEWERS = 8;

export type LiveChat = { n: number; kind: "chat" | "gift" | "join" | "follow"; user: string; name: string; text: string; emoji?: string; qty?: number; at: number };
type Signal = { n: number; from: string; to: string; data: unknown };
export type Live = {
  id: string;
  host: { id: string; name: string };
  title: string;
  startedAt: number;
  hostSeen: number;
  viewers: Map<string, { name: string; seen: number }>;
  chat: LiveChat[];
  signals: Signal[];
  n: number;
  sn: number;
  coins: number;
  guest: { id: string; name: string } | null;
  invites: Map<string, number>;
  raised: Set<string>;
  kicked: Set<string>;
  music: { id: string; title: string; durationMs: number; startedAt: number } | null;
  likes: number;
  likeSeen: Map<string, number>;
  gifters: Map<string, { name: string; coins: number }>;
  ended: boolean;
};

const g = globalThis as unknown as { __lives?: Map<string, Live> };
const lives = (g.__lives ??= new Map<string, Live>());

export function sweep() {
  const now = Date.now();
  for (const [id, l] of lives) {
    if (now - l.hostSeen > 25_000) {
      l.ended = true;
      lives.delete(id);
      continue;
    }
    for (const [v, s] of l.viewers)
      if (now - s.seen > 20_000) {
        l.viewers.delete(v);
        l.raised.delete(v);
        if (l.guest?.id === v) l.guest = null;
      }
  }
}

export const activeLives = () => (sweep(), [...lives.values()].filter((l) => !l.ended));
export const getLive = (id: string) => (sweep(), lives.get(id) ?? null);

export function startLive(host: { id: string; name: string }, title: string): Live {
  for (const l of lives.values()) if (l.host.id === host.id) endLive(l.id);
  const l: Live = { id: randomUUID(), host, title, startedAt: Date.now(), hostSeen: Date.now(), viewers: new Map(), chat: [], signals: [], n: 0, sn: 0, coins: 0, guest: null, invites: new Map(), raised: new Set(), kicked: new Set(), music: null, likes: 0, likeSeen: new Map(), gifters: new Map(), ended: false };
  lives.set(l.id, l);
  return l;
}

export function endLive(id: string) {
  const l = lives.get(id);
  if (l) {
    l.ended = true;
    lives.delete(id);
  }
}

export function addChat(l: Live, e: Omit<LiveChat, "n" | "at">) {
  l.chat.push({ ...e, n: ++l.n, at: Date.now() });
  if (l.chat.length > 200) l.chat.splice(0, l.chat.length - 200);
}

export function addSignal(l: Live, from: string, to: string, data: unknown) {
  l.signals.push({ n: ++l.sn, from, to, data });
  if (l.signals.length > 600) l.signals.splice(0, l.signals.length - 600);
}
