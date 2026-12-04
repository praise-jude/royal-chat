import { pool } from "@/server/db";

// Features an admin can lock behind a follower count. 0 followers = open to everyone.
export const GATES = [
  { key: "live", label: "Go Live", desc: "Broadcast live video and receive gifts" },
  { key: "business", label: "Royal Business", desc: "Business profile, catalogue and quick replies" },
  { key: "gallery", label: "Profile gallery", desc: "Add pictures to your profile" },
  { key: "music", label: "Profile song", desc: "Play a song on your profile" },
  { key: "polls", label: "Polls", desc: "Create polls in chats and groups" },
  { key: "voice_notes", label: "Voice notes", desc: "Send recorded voice messages" },
  { key: "photo_status", label: "Photo statuses", desc: "Post picture statuses" },
] as const;
export type GateKey = (typeof GATES)[number]["key"];

export async function followerCount(userId: string): Promise<number> {
  return (await pool.query("SELECT count(*)::int AS n FROM follows WHERE followee_id = $1", [userId])).rows[0].n;
}

export type GateState = { key: GateKey; label: string; desc: string; min: number; enabled: boolean; unlocked: boolean };

/** Every gate with whether this member has it open. Admins always have everything. */
export async function gateStates(userId: string): Promise<{ followers: number; gates: GateState[] }> {
  const [followers, rows, adm] = await Promise.all([
    followerCount(userId),
    pool.query("SELECT key, min_followers, enabled FROM feature_gates"),
    pool.query("SELECT is_admin FROM users WHERE id = $1", [userId]),
  ]);
  const isAdmin = !!adm.rows[0]?.is_admin;
  const by = new Map(rows.rows.map((r) => [r.key as string, r]));
  return {
    followers,
    gates: GATES.map((g) => {
      const r = by.get(g.key);
      const min = r?.min_followers ?? 0;
      const enabled = r?.enabled ?? true;
      return { ...g, min, enabled, unlocked: isAdmin || (enabled && followers >= min) };
    }),
  };
}

/** null when allowed, otherwise the message to show the member. */
export async function gateError(userId: string, key: GateKey): Promise<string | null> {
  const { followers, gates } = await gateStates(userId);
  const g = gates.find((x) => x.key === key)!;
  if (g.unlocked) return null;
  if (!g.enabled) return `${g.label} is switched off right now.`;
  return `${g.label} unlocks at ${g.min} followers. You have ${followers}.`;
}
