// Group video and voice calls: from a group chat, or a "conference" with any people you pick (or anyone who has the call link). Everyone connects straight to everyone else (peer to peer), so a call holds
// up to MAX people. This server only passes the hand-shake messages and keeps the list of who is in the call.
// Rooms live in memory (single server process) and disappear when the last person leaves.
export const MAX_PEOPLE = 6;
type Part = { name: string; joinedAt: number; seen: number };
type Msg = { n: number; from: string; to: string; data: unknown };
export type Room = { id: string; title: string; video: boolean; startedAt: number; parts: Map<string, Part>; signals: Msg[]; sn: number; rec: { by: string; ok: Set<string> } | null;
  by: string; // who started it (shown on the ringing screen)
  open: boolean; // true for a conference: anyone signed in who has the link may join
  invited: Map<string, number>; // people to ring, and when they were last rung
  declined: Set<string> };

const g = globalThis as unknown as { __grooms?: Map<string, Room> };
const rooms = (g.__grooms ??= new Map<string, Room>());

function sweep() {
  const now = Date.now();
  for (const [id, r] of rooms) {
    for (const [u, p] of r.parts) if (now - p.seen > 20_000) r.parts.delete(u);
    if (r.rec && !r.parts.has(r.rec.by)) r.rec = null; // the person recording left
    if (r.parts.size === 0) rooms.delete(id);
  }
}
export const getRoom = (id: string) => (sweep(), rooms.get(id) ?? null);

/** Join (or start) the call for this group. Returns an error message when it can't be joined. */
export function joinRoom(id: string, user: { id: string; name: string }, title: string, video: boolean, opts: { open?: boolean; invite?: string[] } = {}): { room: Room; started: boolean } | string {
  sweep();
  let r = rooms.get(id);
  let started = false;
  if (!r) {
    r = { id, title, video, startedAt: Date.now(), parts: new Map(), signals: [], sn: 0, rec: null, by: user.name, open: !!opts.open, invited: new Map(), declined: new Set() };
    rooms.set(id, r);
    started = true;
    invite(r, opts.invite ?? []);
  }
  if (!r.parts.has(user.id) && r.parts.size >= MAX_PEOPLE) return `This call is full (${MAX_PEOPLE} people).`;
  const now = Date.now();
  const old = r.parts.get(user.id);
  r.parts.set(user.id, { name: user.name, joinedAt: old?.joinedAt ?? now, seen: now });
  return { room: r, started };
}

export const MAX_INVITED = 12;
export const RING_MS = 40_000;
/** Ring these people (again): they see an incoming call screen until they answer, decline, or it times out. */
export function invite(r: Room, ids: string[]) {
  for (const id of ids) {
    if (r.parts.has(id) || (!r.invited.has(id) && r.invited.size >= MAX_INVITED)) continue;
    r.invited.set(id, Date.now());
    r.declined.delete(id);
  }
}
/** Calls that should be ringing for this person right now. */
export function ringingFor(userId: string): Room[] {
  sweep();
  const now = Date.now();
  return [...rooms.values()].filter((r) => now - (r.invited.get(userId) ?? 0) < RING_MS && !r.parts.has(userId) && !r.declined.has(userId));
}

export function leaveRoom(id: string, userId: string) {
  const r = rooms.get(id);
  if (!r) return;
  r.parts.delete(userId);
  r.invited.delete(userId); // having left, don't ring me back
  r.rec?.ok.delete(userId);
  if (r.rec?.by === userId) r.rec = null;
  r.signals = r.signals.filter((s) => s.from !== userId && s.to !== userId);
  if (r.parts.size === 0) rooms.delete(id);
}

export function addSignal(r: Room, from: string, to: string, data: unknown) {
  r.signals.push({ n: ++r.sn, from, to, data });
  if (r.signals.length > 800) r.signals.splice(0, r.signals.length - 800);
}

export const publicParts = (r: Room) => [...r.parts.entries()].map(([id, p]) => ({ id, name: p.name, joinedAt: p.joinedAt }));
export const activeGroupCallCount = () => (sweep(), rooms.size);
