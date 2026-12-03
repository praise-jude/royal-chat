// In-process pub/sub for live updates over Server-Sent Events (single server process).
export type LiveEvent = { type: "chat" | "call"; conversationId?: string; signal?: { callId: string; n: number; data: unknown } };
type Sub = (e: LiveEvent) => void;

const g = globalThis as unknown as { __subs?: Map<string, Set<Sub>> };
const subs = (g.__subs ??= new Map<string, Set<Sub>>());

export function subscribe(userId: string, fn: Sub) {
  let set = subs.get(userId);
  if (!set) subs.set(userId, (set = new Set()));
  set.add(fn);
  return () => {
    set.delete(fn);
    if (!set.size) subs.delete(userId);
  };
}

export function publish(userIds: string[], e: LiveEvent) {
  for (const u of userIds) subs.get(u)?.forEach((fn) => fn(e));
}
