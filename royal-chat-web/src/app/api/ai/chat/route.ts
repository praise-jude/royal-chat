import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { aiChat, aiEnabled, type AiMsg } from "@/server/ai";
import { pool } from "@/server/db";
import { premiumOf } from "@/server/settings";

const FREE_PER_DAY = 40;
const PREMIUM_PER_DAY = 300;

// Ask Royal AI. Body: { messages: [{ role: "user" | "assistant", content }] } (the last few turns).
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (!aiEnabled()) return fail("Royal AI isn't switched on yet. Please try again soon.", 503);
  if (tooMany(`ai:${me.id}`, 20)) return fail("You're asking very quickly. Wait a minute and try again.", 429);
  const b = await readJson(req);
  const raw = Array.isArray(b?.messages) ? b.messages : [];
  const messages: AiMsg[] = raw
    .slice(-12)
    .map((m: unknown) => ({ role: (m as { role?: string })?.role === "assistant" ? "assistant" : "user", content: String((m as { content?: unknown })?.content ?? "").slice(0, 4000) }) as AiMsg)
    .filter((m: AiMsg) => m.content.trim());
  if (!messages.length || messages[messages.length - 1].role !== "user") return fail("Type a question first.");
  const inChars = messages.reduce((n, m) => n + m.content.length, 0);
  if (inChars > 14_000) return fail("That conversation is too long. Start a new chat.");

  const cap = (await premiumOf(me.id)) ? PREMIUM_PER_DAY : FREE_PER_DAY;
  const used = (await pool.query("SELECT count(*)::int AS n FROM ai_usage WHERE user_id = $1 AND ok AND at > now() - interval '24 hours'", [me.id])).rows[0].n;
  if (used >= cap) return fail(`You've used your ${cap} free Royal AI questions for today. They come back tomorrow${cap === FREE_PER_DAY ? ", or get Royal Premium for more" : ""}.`, 429);

  try {
    const reply = await aiChat(messages);
    await pool.query("INSERT INTO ai_usage (user_id, in_chars, out_chars) VALUES ($1, $2, $3)", [me.id, inChars, reply.length]);
    return json({ reply, left: cap - used - 1 });
  } catch {
    await pool.query("INSERT INTO ai_usage (user_id, in_chars, out_chars, ok) VALUES ($1, $2, 0, false)", [me.id, inChars]).catch(() => {});
    return fail("Royal AI is busy right now. Try again in a moment.", 503);
  }
}
