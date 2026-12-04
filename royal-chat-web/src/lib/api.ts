export type Me = { id: string; username: string; displayName: string; about?: string | null; avatarV?: number; verified?: boolean; settings?: { sounds?: boolean; fontSize?: "small" | "normal" | "large" } };
export type Conversation = {
  id: string;
  kind: "direct" | "group";
  memberCount: number;
  other: Me;
  online: boolean;
  lastSeen: string | null;
  last: { body: string; at: string; mine: boolean; sender: string | null } | null;
  unread: number;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  disappearSecs: number | null;
  encrypted: boolean;
  locked?: boolean;
  lockedNow?: boolean;
  draft?: string;
};
export type Attachment = { id: string; name: string; mime: string; size: number; durationMs: number | null };
export type Poll = { question: string; multi: boolean; voters: number; options: { text: string; votes: number; mine: boolean }[] };
export type Reaction = { emoji: string; count: number; mine: boolean };
export type ChatMessage = {
  id: number;
  mine: boolean;
  sender: string;
  senderVerified?: boolean;
  attachment: Attachment | null;
  body: string;
  deleted: boolean;
  at: string;
  read: boolean;
  delivered?: boolean;
  enc: boolean;
  auto?: boolean;
  kv: number | null;
  edited: boolean;
  forwarded: boolean;
  starred: boolean;
  poll?: Poll | null;
  viewOnce?: { opened: boolean } | null;
  expiresAt: string | null;
  replyTo: { id: number; mine: boolean; body: string; enc: boolean; deleted: boolean } | null;
  reactions: Reaction[];
};
export type Peer = { online: boolean; lastSeen: string | null; typing: boolean; typingNames: string[] };
export type Member = { id: string; username: string; displayName: string; role: "admin" | "member"; avatarV?: number; verified?: boolean; online: boolean; me: boolean };
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export function presenceText(p: { online: boolean; lastSeen: string | null; typing?: boolean }) {
  if (p.typing) return "typing…";
  if (p.online) return "online";
  if (!p.lastSeen) return "";
  return `last seen ${shortTime(p.lastSeen)}`;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// Speed: every request costs about a third of a second on the way to the server, so identical reads that happen at the
// same moment share one request, and the last answer is remembered so a screen can paint instantly (then refresh).
const answers = new Map<string, unknown>();
const flights = new Map<string, Promise<unknown>>();
/** The last answer for a GET path, or undefined. Use it for a screen's first paint; the screen still refreshes. */
export const peek = <T,>(path: string): T | undefined => answers.get(path) as T | undefined;

export function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const get = !init?.body && (!init?.method || init.method === "GET");
  if (!get) {
    if (path.startsWith("/auth") || path.startsWith("/accounts")) answers.clear(); // another person may be signing in
    return send<T>(path, init);
  }
  const running = flights.get(path);
  if (running) return running as Promise<T>;
  const p = send<T>(path, init)
    .then((v) => {
      answers.set(path, v);
      return v;
    })
    .finally(() => flights.delete(path));
  flights.set(path, p);
  return p;
}

async function send<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: init?.method ?? (init?.body ? "POST" : "GET"),
      headers: init?.body ? { "content-type": "application/json" } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    // No answer within 30 seconds: stop waiting so the screen doesn't stay stuck on "Please wait…".
    if ((e as Error).name === "TimeoutError" || (e as Error).name === "AbortError") throw new ApiError("This is taking too long. Check your internet connection and try again.", 0);
    throw e;
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) answers.clear();
  if (!res.ok) throw new ApiError(data.error ?? (res.status >= 500 ? "The server is busy right now. Try again in a moment." : "Something went wrong."), res.status);
  return data as T;
}

/** Uploads a file or recorded blob to a conversation; returns the attachment to reference when sending the message. */
export async function uploadFile(convId: string, file: Blob, name: string, durationMs?: number): Promise<Attachment> {
  const res = await fetch(`/api/conversations/${convId}/attachments`, {
    method: "POST",
    headers: {
      "content-type": file.type || "application/octet-stream",
      "x-filename": encodeURIComponent(name),
      ...(durationMs ? { "x-duration-ms": String(Math.round(durationMs)) } : {}),
    },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Upload failed.", res.status);
  return data.attachment as Attachment;
}

export const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function shortTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  return days < 7 ? d.toLocaleDateString([], { weekday: "short" }) : d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export type Community = {
  id: string;
  name: string;
  description: string;
  members: number;
  joined: boolean;
  last: { body: string; at: string } | null;
};
export type Post = { id: number; body: string; at: string; author: { username: string; displayName: string } };
export type StatusItem = { id: number; body: string; at: string; viewed: boolean; bg: string | null; photo: boolean; likes: number; liked: boolean; views: number };
export type StatusGroup = { user: Me; mine: boolean; statuses: StatusItem[] };
export const STATUS_BGS = ["sunset", "ocean", "violet", "forest", "rose", "gold", "night", "aurora"] as const;

/** "Today, 8:15 PM" / "Yesterday, 9:02 AM" / "Mon, 8:15 PM" */
export function timeLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `Today, ${t}`;
  const y = new Date(now.getTime() - 86_400_000);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${t}`;
  return `${d.toLocaleDateString([], { weekday: "short" })}, ${t}`;
}

export function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`;
}

export const DISAPPEAR: { label: string; secs: number | null }[] = [
  { label: "Off", secs: null },
  { label: "1 hour", secs: 3600 },
  { label: "24 hours", secs: 86400 },
  { label: "7 days", secs: 604800 },
  { label: "90 days", secs: 7776000 },
];
export const disappearLabel = (secs: number | null) => DISAPPEAR.find((d) => d.secs === secs)?.label ?? "Off";
export type Starred = { id: number; conversationId: string; chat: string; sender: string; body: string; at: string };

export type Gift = { id: string; name: string; emoji: string; cost: number };
export type Wallet = { coins: number; canClaim: boolean; dailyCoins: number; gifts: Gift[] };
export type Person = { id: string; username: string; displayName: string; avatarV?: number; verified?: boolean };
export type FriendState = "none" | "friends" | "sent" | "received";
export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  about: string;
  avatarV: number;
  verified: boolean;
  me: boolean;
  blocked: boolean;
  gallery: { id: string; caption: string }[];
  music: { title: string } | null;
  gifts: { id: string; emoji: string; name: string; count: number }[];
  friend: FriendState;
  premium?: boolean;
  gender?: string;
  birthday?: string;
  birthdayToday?: boolean;
  followers: number;
  following: number;
  iFollow: boolean;
  liveId: string | null;
};

export type Biz = { name: string; category: string; description: string; address: string; hours: string; website: string };
export type CatalogItem = { id: string; name: string; description: string; price: number | null; currency: string; photo: boolean; available: boolean };
export type QuickReply = { id: number; shortcut: string; text: string };
export const CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"];
export const money = (price: number | null, currency: string) => (price === null ? "Ask for price" : new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: price % 1 ? 2 : 0 }).format(price));
