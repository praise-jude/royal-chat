import { pool } from "./db";

// Automatic abuse detection. It only ever looks at content the server can read: messages in chats that are NOT
// end-to-end encrypted, statuses, live chat, profile text, community posts and business listings.
// A match never blocks anything: it is sent to the admins' "Flagged" queue for a person to review.

const WORDS = [
  // swearing and sexual insults
  "fuck", "fucker", "motherfucker", "shit", "bullshit", "bitch", "bastard", "asshole", "arsehole", "dickhead", "cunt", "pussy", "slut", "whore", "wanker", "prick", "dumbass", "jackass",
  // personal insults
  "idiot", "stupid", "moron", "imbecile", "retard", "fool", "useless", "trash", "ugly pig",
  // Nigerian / pidgin / Yoruba insults commonly used as abuse
  "mumu", "ashawo", "olosho", "oloshi", "yeye", "ode", "ndiya", "ogbeni oloshi", "your mother", "ur mama", "your mama",
];
const THREATS = [
  /\b(i|we)\s*(will|ll|shall|go|gonna|am going to|m going to)\s*(kill|beat|hurt|stab|shoot|destroy|finish|murder|rape|slap|burn|deal with|waste)\s*(you|u|ya|your family)\b/,
  /\bkill\s*(yourself|urself|ur self)\b/,
  /\b(i|we)\s*(will|ll|shall|go|gonna)\s*(find|come for|come after|get)\s*(you|u)\b/,
  /\b(you|u)\s*(will|ll|go)\s*(die|regret)\b/,
  /\bi\s*(will|ll)\s*(make|see)\s*(you|u)\s*(suffer|cry|pay)\b/,
];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "€": "e" };
// Two readings of the text: letters repeated 3+ times squeezed to two ("fuuuck" -> "fuuck") and to one ("fuuuck" -> "fuck").
const norm = (t: string, keep: 1 | 2 = 2) =>
  t
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0134-57@$!€]/g, (c) => LEET[c] ?? c)
    .replace(/([a-z])\1{2,}/g, keep === 2 ? "$1$1" : "$1");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const reFor = (term: string) => {
  const letters = term.split("").map((c) => (c === " " ? "\\s+" : escape(c)));
  // letters may be separated by up to 2 symbols or spaces ("f.u.c.k"), and common endings are allowed ("fucking", "idiots")
  const body = term.length >= 4 && !term.includes(" ") ? letters.join("[\\W_]{0,2}") : letters.join("");
  return new RegExp(`(?<![a-z])${body}(?:s|es|ed|ing|er|ers|y)?(?![a-z])`, "i");
};
const base = WORDS.map((w) => ({ w, re: reFor(w) }));

let custom: { at: number; list: { w: string; re: RegExp }[] } = { at: 0, list: [] };
async function customWords() {
  if (Date.now() - custom.at < 60_000) return custom.list;
  try {
    const { rows } = await pool.query("SELECT word FROM banned_words");
    custom = { at: Date.now(), list: rows.map((r) => ({ w: r.word as string, re: reFor(r.word) })) };
  } catch {
    custom.at = Date.now();
  }
  return custom.list;
}
export const refreshWords = () => (custom.at = 0);

/** Returns the abusive words / threats found in a piece of text (empty when it is clean). */
export async function scan(text: string): Promise<string[]> {
  if (!text || text.length < 2) return [];
  const n = norm(text);
  const m = norm(text, 1);
  const hits = new Set<string>();
  for (const { w, re } of [...base, ...(await customWords())]) if (re.test(n) || re.test(m)) hits.add(w);
  for (const re of THREATS) if (re.test(n) || re.test(m)) hits.add("threat");
  return [...hits];
}

export type Source = "message" | "status" | "live" | "profile" | "community" | "business";

/** Checks text and, if it contains abuse, adds it to the admin review queue. Never throws and never blocks the request. */
export async function moderate(userId: string, source: Source, text: string, opts: { conversationId?: string; ref?: string } = {}) {
  try {
    const terms = await scan(text);
    if (!terms.length) return;
    await pool.query("INSERT INTO flags (user_id, source, conversation_id, ref, excerpt, terms) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING", [
      userId,
      source,
      opts.conversationId ?? null,
      opts.ref ?? null,
      text.slice(0, 240),
      terms,
    ]);
  } catch {
    /* moderation must never break sending */
  }
}
