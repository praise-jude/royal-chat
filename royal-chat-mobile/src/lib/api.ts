import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Override with EXPO_PUBLIC_API_URL (e.g. a local dev server) when testing.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://chat.royalmancloud.com";

export type Me = { id: string; username: string; displayName: string };
export type Conversation = {
  id: string;
  other: Me;
  online: boolean;
  lastSeen: string | null;
  last: { body: string; at: string; mine: boolean } | null;
  unread: number;
};
export type Reaction = { emoji: string; count: number; mine: boolean };
export type ChatMessage = {
  id: number;
  mine: boolean;
  body: string;
  deleted: boolean;
  at: string;
  read: boolean;
  replyTo: { id: number; mine: boolean; body: string; deleted: boolean } | null;
  reactions: Reaction[];
};
export type Peer = { online: boolean; lastSeen: string | null; typing: boolean };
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
export type StatusItem = { id: number; body: string; at: string; viewed: boolean };
export type StatusGroup = { user: Me; mine: boolean; statuses: StatusItem[] };
