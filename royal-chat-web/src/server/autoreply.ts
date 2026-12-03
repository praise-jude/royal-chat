import { pool } from "./db";
import { memberIds } from "./conv";
import { publish } from "./events";
import { isPremium } from "./settings";

// Auto-reply ("AI chat automation"): when someone writes to a member who turned it on, we answer for them once an hour per chat.
// Modes: away (one fixed message), rules (keyword -> reply, Premium) and ai (Claude writes a short reply, Premium, needs ANTHROPIC_API_KEY).
const last = new Map<string, number>();
const HOUR = 3_600_000;

async function aiReply(ownerName: string, away: string, incoming: string): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 200,
        system: `You write a short, friendly auto-reply (max 2 sentences) on behalf of ${ownerName}, who is away from their phone. Say they will reply soon. Never promise anything, share personal details, or agree to payments. ${away ? `Their away note: ${away}` : ""} Reply in the same language as the message.`,
        messages: [{ role: "user", content: incoming.slice(0, 500) }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const d = (await res.json()) as { content?: { type: string; text?: string }[] };
    return d.content?.find((c) => c.type === "text")?.text?.trim().slice(0, 500) || null;
  } catch {
    return null;
  }
}

/** Called after a plaintext direct message was received. Never throws. */
export async function maybeAutoReply(convId: string, senderId: string, text: string) {
  try {
    const r = (
      await pool.query(
        `SELECT u.id, u.display_name, u.auto_reply, u.premium_until, c.kind FROM conversation_members m
         JOIN users u ON u.id = m.user_id JOIN conversations c ON c.id = m.conversation_id
         WHERE m.conversation_id = $1 AND m.user_id <> $2 AND c.kind = 'direct' AND c.encrypted = false`,
        [convId, senderId],
      )
    ).rows[0];
    const a = r?.auto_reply as { mode?: string; text?: string; rules?: { when: string; reply: string }[] } | undefined;
    if (!r || !a || !a.mode || a.mode === "off") return;
    const k = `${convId}:${r.id}`;
    if (Date.now() - (last.get(k) ?? 0) < HOUR) return;
    const premium = isPremium(r.premium_until);
    const away = a.text?.trim() || "Thanks for your message! I'm away right now and will reply as soon as I can.";
    let reply: string | null = null;
    if (a.mode === "rules" && premium) reply = a.rules?.find((x) => text.toLowerCase().includes(x.when))?.reply ?? away;
    else if (a.mode === "ai" && premium) reply = (await aiReply(r.display_name, a.text ?? "", text)) ?? away;
    else reply = away;
    last.set(k, Date.now());
    await pool.query("INSERT INTO messages (conversation_id, sender_id, body, auto) VALUES ($1, $2, $3, true)", [convId, r.id, reply]);
    publish(await memberIds(convId), { type: "chat", conversationId: convId });
  } catch {
    /* auto-reply must never break sending */
  }
}
