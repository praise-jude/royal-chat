import { pool } from "./db";

// Royal Guard: automatic abuse screening. It only ever looks at content the server can read: messages in chats that
// are NOT end-to-end encrypted, statuses, live chat, profile text, community posts and business listings.
// It runs on our own server (nothing is sent to any outside AI service), scores what it finds by category and
// severity, learns from the admins' "abuse / not abuse" decisions, and reports everything to the admin center.
// Matches never block a message: a person reviews them (unless an admin switches on auto-suspend for repeat offenders).

export type Category = "profanity" | "insult" | "sexual" | "hate" | "threat" | "selfharm" | "scam";
const WEIGHT: Record<Category, number> = { profanity: 1, insult: 2, sexual: 2, scam: 2, hate: 4, threat: 5, selfharm: 5 };
const ALWAYS_HIGH: Category[] = ["threat", "selfharm", "hate"];

const LEXICON: Record<Category, string[]> = {
  profanity: [
    "fuck", "fucker", "motherfucker", "shit", "bullshit", "asshole", "arsehole", "dickhead", "bastard", "damn you", "piss off", "crap",
    "putain", "merde", "mierda", "joder", // French / Spanish
  ],
  insult: [
    "idiot", "stupid", "moron", "imbecile", "retard", "fool", "useless", "trash", "dumbass", "jackass", "loser", "ugly pig", "shut up", "stfu", "bitch", "wanker", "prick", "scumbag", "psycho",
    "mumu", "yeye", "ode", "olodo", "agbaya", "omo ale", "werey", "ndiya", "throway", "onye ara", "nkita", "wawa", "banza", "dan iska", "connard", "pendejo", "cabron", "idiota", "estupido", "dummkopf", "arschloch",
    "your mother", "ur mama", "your mama", "your father",
  ],
  sexual: [
    "slut", "whore", "cunt", "pussy", "dick", "cock", "nude", "nudes", "send nudes", "sex video", "suck my", "blow job", "blowjob", "boobs", "porn", "ashawo", "olosho", "oloshi", "ogbeni oloshi", "karuwa", "salope", "puta", "hijo de puta",
  ],
  hate: [
    "nigger", "faggot", "kike", "chink", "spic", "tranny", "dirty muslim", "dirty christian", "go back to your country", "monkey", "animals like you",
  ],
  threat: [],
  selfharm: [],
  scam: [],
};

const PATTERNS: { cat: Category; label: string; re: RegExp }[] = [
  { cat: "threat", label: "threat", re: /\b(i|we)\s*(will|ll|shall|go|gonna|am going to|m going to)\s*(kill|beat|hurt|stab|shoot|destroy|finish|murder|rape|slap|burn|deal with|waste|flog)\s*(you|u|ya|your family)\b/ },
  { cat: "threat", label: "threat", re: /\b(i|we)\s*(will|ll|shall|go|gonna)\s*(find|come for|come after|get)\s*(you|u)\b/ },
  { cat: "threat", label: "threat", re: /\b(you|u)\s*(will|ll|go)\s*(die|regret)\b/ },
  { cat: "threat", label: "threat", re: /\bi\s*(will|ll)\s*(make|see)\s*(you|u)\s*(suffer|cry|pay)\b/ },
  { cat: "threat", label: "threat", re: /\b(i|we)\s*(know|go find)\s*where\s*(you|u)\s*(live|stay)\b/ },
  { cat: "selfharm", label: "telling someone to self-harm", re: /\bkill\s*(yourself|urself|ur self)\b/ },
  { cat: "selfharm", label: "telling someone to self-harm", re: /\b(go|just)\s*(and\s*)?(die|hang yourself|jump)\b/ },
  { cat: "scam", label: "asking for secret codes", re: /\b(send|give|share|tell)\s*(me)?\s*(your|ur)?\s*(otp|pin|bvn|password|cvv|card number|verification code)\b/ },
  { cat: "scam", label: "get-rich scam", re: /\b(double|triple)\s*(your|ur)\s*(money|investment)\b|\bguaranteed\s*(profit|returns?)\b/ },
  { cat: "scam", label: "prize scam", re: /\b(you|u)\s*(have\s*)?won\b.*\b(claim|click|send)\b/ },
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
const base = (Object.keys(LEXICON) as Category[]).flatMap((cat) => LEXICON[cat].map((w) => ({ w, cat, re: reFor(w) })));

let custom: { at: number; list: { w: string; cat: Category; re: RegExp }[] } = { at: 0, list: [] };
async function customWords() {
  if (Date.now() - custom.at < 60_000) return custom.list;
  try {
    const { rows } = await pool.query("SELECT word FROM banned_words");
    custom = { at: Date.now(), list: rows.map((r) => ({ w: r.word as string, cat: "insult" as Category, re: reFor(r.word) })) };
  } catch {
    custom.at = Date.now();
  }
  return custom.list;
}
export const refreshWords = () => {
  custom.at = 0;
  learned.at = 0;
};

// What the admins' decisions have taught the guard: a mild word dismissed many times as "not abuse" stops being flagged.
let learned: { at: number; quiet: Set<string> } = { at: 0, quiet: new Set() };
async function quietTerms() {
  if (Date.now() - learned.at < 60_000) return learned.quiet;
  try {
    const { rows } = await pool.query("SELECT term FROM guard_term_stats WHERE dismissed >= 5 AND dismissed >= 3 * (confirmed + 1)");
    learned = { at: Date.now(), quiet: new Set(rows.map((r) => r.term as string)) };
  } catch {
    learned.at = Date.now();
  }
  return learned.quiet;
}

export type Verdict = { terms: string[]; category: Category; severity: 1 | 2 | 3; score: number; note: string };

/** Looks at a piece of text and returns what is wrong with it, or null when it is clean. */
export async function assess(text: string): Promise<Verdict | null> {
  if (!text || text.length < 2) return null;
  const n = norm(text);
  const m = norm(text, 1);
  const quiet = await quietTerms();
  const found = new Map<string, Category>();
  for (const { w, cat, re } of [...base, ...(await customWords())]) {
    if (!(re.test(n) || re.test(m))) continue;
    if (quiet.has(w) && (cat === "profanity" || cat === "insult")) continue; // learned: usually harmless here
    found.set(w, cat);
  }
  for (const p of PATTERNS) if (p.re.test(n) || p.re.test(m)) found.set(p.label, p.cat);
  if (!found.size) return null;

  let score = 0;
  let top: Category = "profanity";
  for (const cat of found.values()) {
    score += WEIGHT[cat];
    if (WEIGHT[cat] > WEIGHT[top]) top = cat;
  }
  const targeted = /\b(you|u|ur|your|youre|ya|ure|una|unu|oga)\b/.test(n);
  if (targeted) score *= 1.5; // aimed at a person is worse than swearing in general
  const letters = text.replace(/[^a-zA-Z]/g, "");
  const shouting = letters.length >= 8 && letters.replace(/[^A-Z]/g, "").length / letters.length > 0.7;
  if (shouting) score += 1;
  if (found.size >= 3) score += 1;
  const severity = (ALWAYS_HIGH.includes(top) || score >= 6 ? 3 : score >= 3 ? 2 : 1) as 1 | 2 | 3;
  const notes = [targeted ? "aimed at a person" : "", shouting ? "shouting" : "", found.size >= 3 ? "several offensive terms" : ""].filter(Boolean);
  return { terms: [...found.keys()], category: top, severity, score: Math.round(score * 10) / 10, note: notes.join(", ") };
}

/** Kept for older callers: just the matched terms. */
export async function scan(text: string): Promise<string[]> {
  return (await assess(text))?.terms ?? [];
}

export type Source = "message" | "status" | "live" | "profile" | "community" | "business";

async function guardSettings(): Promise<{ autoSuspend: boolean; threshold: number }> {
  try {
    const v = (await pool.query("SELECT value FROM platform_settings WHERE key = 'guard'")).rows[0]?.value;
    return { autoSuspend: v?.autoSuspend === true, threshold: Math.min(20, Math.max(1, Number(v?.threshold) || 3)) };
  } catch {
    return { autoSuspend: false, threshold: 3 };
  }
}

/** Screens text and, if it is abusive, reports it to the admin review queue. Never throws and never blocks the request. */
export async function moderate(userId: string, source: Source, text: string, opts: { conversationId?: string; ref?: string } = {}) {
  try {
    const v = await assess(text);
    void pool.query("INSERT INTO guard_daily (day, scanned, flagged) VALUES (current_date, 1, $1) ON CONFLICT (day) DO UPDATE SET scanned = guard_daily.scanned + 1, flagged = guard_daily.flagged + $1", [v ? 1 : 0]).catch(() => {});
    if (!v) return;
    const ins = await pool.query(
      "INSERT INTO flags (user_id, source, conversation_id, ref, excerpt, terms, category, severity, score, note) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING RETURNING id",
      [userId, source, opts.conversationId ?? null, opts.ref ?? null, text.slice(0, 240), v.terms, v.category, v.severity, v.score, v.note || null],
    );
    if (!ins.rowCount || v.severity < 3) return;
    // Optional: an admin can let the guard suspend people who keep sending serious abuse.
    const s = await guardSettings();
    if (!s.autoSuspend) return;
    const n = (await pool.query("SELECT count(*)::int AS n FROM flags WHERE user_id = $1 AND severity = 3 AND created_at > now() - interval '24 hours'", [userId])).rows[0].n;
    if (n < s.threshold) return;
    const done = await pool.query("UPDATE users SET suspended = true WHERE id = $1 AND NOT suspended AND NOT is_admin RETURNING id", [userId]);
    if (done.rowCount) {
      await pool.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
      await pool.query("INSERT INTO admin_log (admin_id, action, target_id, detail) VALUES (NULL, 'guard-suspend', $1, $2)", [userId, `${n} serious flags in 24 hours`]);
    }
  } catch {
    /* moderation must never break sending */
  }
}
