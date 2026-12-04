import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Override with EXPO_PUBLIC_API_URL (e.g. a local dev server) when testing.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://royalchat.royalmancloud.com";

export type Me = { id: string; username: string; displayName: string; about?: string | null; avatarV?: number; phoneHint?: string | null; verified?: boolean; readReceipts?: boolean; showLastSeen?: boolean; findable?: boolean };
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
};
export type Attachment = { id: string; name: string; mime: string; size: number; durationMs: number | null };
export type Reaction = { emoji: string; count: number; mine: boolean };
export type Poll = { question: string; multi: boolean; voters: number; options: { text: string; votes: number; mine: boolean }[] };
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
  enc: boolean;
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

const TOKEN_KEY = "royal-session";
// SecureStore (Keychain / Keystore) on phones; AsyncStorage only for the web preview.
export const tokenStore = {
  get: () => (Platform.OS === "web" ? AsyncStorage.getItem(TOKEN_KEY) : SecureStore.getItemAsync(TOKEN_KEY)),
  set: (v: string) => (Platform.OS === "web" ? AsyncStorage.setItem(TOKEN_KEY, v) : SecureStore.setItemAsync(TOKEN_KEY, v)),
  clear: () => (Platform.OS === "web" ? AsyncStorage.removeItem(TOKEN_KEY) : SecureStore.deleteItemAsync(TOKEN_KEY)),
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, opts: { token?: string | null; body?: unknown; method?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: {
        ...(opts.body ? { "content-type": "application/json" } : {}),
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? "Something went wrong.", res.status);
  return data as T;
}

/** Uploads a local file (picked or recorded) to a conversation and returns the attachment to reference in a message. */
export async function uploadFile(token: string | null, convId: string, file: { uri: string; name: string; mime: string }, durationMs?: number): Promise<Attachment> {
  let res: Response;
  try {
    const blob = await (await fetch(file.uri)).blob();
    res = await fetch(`${API_URL}/api/conversations/${convId}/attachments`, {
      method: "POST",
      headers: {
        "content-type": file.mime || "application/octet-stream",
        "x-filename": encodeURIComponent(file.name),
        ...(durationMs ? { "x-duration-ms": String(Math.round(durationMs)) } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
  } catch {
    throw new ApiError("Upload failed. Check your connection.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? "Upload failed.", res.status);
  return (data as { attachment: Attachment }).attachment;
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
export const avatarUrl = (userId: string, v: number) => `${API_URL}/api/users/${userId}/avatar?v=${v}`;
export const attachmentUrl = (id: string) => `${API_URL}/api/attachments/${id}`;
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
export const BG_COLORS: Record<string, [string, string]> = {
  sunset: ["#2b1055", "#d4507a"],
  ocean: ["#031a38", "#1aa7c9"],
  violet: ["#1b0f3d", "#8a4dff"],
  forest: ["#07231c", "#2f9c6b"],
  rose: ["#5a1030", "#ff7aa2"],
  gold: ["#4a2c05", "#ffd36b"],
  night: ["#050720", "#151a52"],
  aurora: ["#0f2027", "#3dd6a0"],
  photo: ["#02021a", "#02021a"],
};

export type Gift = { id: string; name: string; emoji: string; cost: number };
export type Wallet = { coins: number; canClaim: boolean; dailyCoins: number; gifts: Gift[] };
export type Person = { id: string; username: string; displayName: string; avatarV?: number; verified?: boolean };
export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  about: string;
  avatarV: number;
  verified: boolean;
  premium?: boolean;
  gender?: string;
  birthday?: string;
  birthdayToday?: boolean;
  me: boolean;
  blocked: boolean;
  gallery: { id: string; caption: string }[];
  music: { title: string } | null;
  gifts: { id: string; emoji: string; name: string; count: number }[];
  friend: "none" | "friends" | "sent" | "received";
  followers: number;
  following: number;
  iFollow: boolean;
  liveId: string | null;
};
export type Biz = { name: string; category: string; description: string; address: string; hours: string; website: string };
export type CatalogItem = { id: string; name: string; description: string; price: number | null; currency: string; photo: boolean; available: boolean };
export const money = (price: number | null, currency: string) => {
  if (price === null) return "Ask for price";
  const sym: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€", GHS: "GH₵", KES: "KSh ", ZAR: "R" };
  return `${sym[currency] ?? currency + " "}${price.toLocaleString(undefined, { maximumFractionDigits: price % 1 ? 2 : 0 })}`;
};
export function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`;
}
export function timeLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `Today, ${t}`;
  const y = new Date(now.getTime() - 86_400_000);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${t}`;
  return `${d.toLocaleDateString([], { weekday: "short" })}, ${t}`;
}
export const photoUrl = (path: string) => `${API_URL}/api${path}`;

export const CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"];
export type QuickReply = { id: string; shortcut: string; text: string };

/** Upload a local file (picked from the gallery or files) as the raw request body. */
export async function putFile(path: string, method: "POST" | "PUT", uri: string, mime: string, token: string | null, headers: Record<string, string> = {}) {
  const blob = await (await fetch(uri)).blob();
  const res = await fetch(`${API_URL}/api${path}`, { method, headers: { "content-type": mime, authorization: `Bearer ${token}`, ...headers }, body: blob });
  const d = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(d.error ?? "Upload failed.", res.status);
  return d;
}
