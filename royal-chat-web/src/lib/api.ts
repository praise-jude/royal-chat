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

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong.", res.status);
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
