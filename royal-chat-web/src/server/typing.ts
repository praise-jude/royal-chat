// In-memory typing indicators (single server process). Entries expire after 4 seconds.
const g = globalThis as unknown as { __typing?: Map<string, number> };
const map = (g.__typing ??= new Map<string, number>());

export const setTyping = (convId: string, userId: string) => map.set(`${convId}:${userId}`, Date.now());
export const isTyping = (convId: string, userId: string) => Date.now() - (map.get(`${convId}:${userId}`) ?? 0) < 4000;
export const typingUsers = (convId: string, userIds: string[]) => userIds.filter((u) => isTyping(convId, u));

// Online = seen in the last 45 seconds (any API call counts as a heartbeat).
export const isOnline = (lastSeen: string | Date | null) => !!lastSeen && Date.now() - new Date(lastSeen).getTime() < 45_000;
