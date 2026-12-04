// Royal AI: talks to any "OpenAI-compatible" chat service, so you can use a free one (Groq, Google Gemini, OpenRouter) or another.
// Set in /opt/royal-chat/.env (use /usr/local/bin/royal-chat-set-ai):
//   AI_PROVIDER = groq | gemini | openrouter | custom    AI_API_KEY = the key    (custom also needs AI_BASE_URL and AI_MODEL)
//   AI_MODEL is optional: each provider has a sensible free default.
// The key lives only on the server. Only what a member types into Royal AI is sent; their chats are never sent.

const PRESETS: Record<string, { base: string; model: string }> = {
  groq: { base: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b" },
  gemini: { base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.0-flash" },
  openrouter: { base: "https://openrouter.ai/api/v1", model: "meta-llama/llama-3.3-70b-instruct:free" },
};

export function aiConfig() {
  const key = process.env.AI_API_KEY;
  const preset = PRESETS[process.env.AI_PROVIDER ?? ""];
  const base = process.env.AI_BASE_URL ?? preset?.base;
  const model = process.env.AI_MODEL ?? preset?.model;
  return key && base && model ? { key, base: base.replace(/\/$/, ""), model } : null;
}
export const aiEnabled = () => !!aiConfig();

const SYSTEM = `You are Royal AI, the assistant inside the Royal Chat app.
Be helpful, warm and concise. Reply in the language the person writes in (English, Nigerian Pidgin, Hausa, Yoruba, Igbo, French, Spanish and others).
You cannot see the person's chats, contacts, files or location, and you never pretend to. If asked to summarise their messages, explain that you can only work with text they type to you here.
Good uses: writing and rewriting messages, translating, explaining things, homework help, business ideas, everyday questions.
Do not help with harassment, abuse, scams, hacking, self-harm or anything illegal. Keep answers short unless asked for detail.
Write in plain text: no Markdown symbols such as ** or # or backticks. For lists, use simple lines starting with a dash.`;

export type AiMsg = { role: "user" | "assistant"; content: string };

/** Asks the AI service for a reply to this conversation. Throws if the service is not set up or fails. */
export async function aiChat(messages: AiMsg[]): Promise<string> {
  const c = aiConfig();
  if (!c) throw new Error("not configured");
  const res = await fetch(`${c.base}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${c.key}`, "content-type": "application/json" },
    // gpt-oss models "think" first: ask for light thinking so the answer is quick and fits in the token budget.
    body: JSON.stringify({ model: c.model, messages: [{ role: "system", content: SYSTEM }, ...messages], max_tokens: 1200, temperature: 0.6, ...(c.model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}) }),
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) throw new Error(`AI service ${res.status}`);
  const d = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = d.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("empty reply");
  return text.slice(0, 4000);
}
