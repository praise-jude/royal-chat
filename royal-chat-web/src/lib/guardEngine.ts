// The Royalman Safety engine: pure text analysis (no database, no network) so it can be tested on its own.
// It finds offensive words and phrases (also when disguised with capitals, repeated letters, spacing, symbols,
// numbers or look-alike letters), looks at context (quoted speech, discussion, jokes), and decides how serious it is.
import type { Action, Category } from "./guardSeed";
export type { Action, Category };

export type Row = { word: string; language?: string; category: Category; severity: 1 | 2 | 3; action: Action };
export type Verdict = {
  terms: string[];
  category: Category;
  severity: 1 | 2 | 3;
  action: Action;
  score: number;
  note: string;
  urgent: boolean;
  contextual: boolean;
  languages: string[];
};

const CAT_ORDER: Category[] = ["threat", "selfharm", "hate", "sexual", "insult", "scam", "profanity"];
const RANK: Record<Action, number> = { warn: 0, flag: 1, hide: 2, escalate: 3 };
const FROM_RANK: Action[] = ["warn", "flag", "hide", "escalate"];

// Things a word list can't express: threats, telling someone to self-harm, scams.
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

// Rude emoji. The finger is rude on its own; animals and poop only count when aimed at a person ("you 💩").
const RAW_EMOJI: { label: string; re: RegExp; severity: 1 | 2 }[] = [
  { label: "🖕", re: /🖕/u, severity: 2 },
  { label: "insulting emoji aimed at someone", re: /\b(you|u|ur|your|youre)\b[^\n]{0,14}(💩|🐷|🐖|🤡|🐍|🐕|🐶|🦍|🐒|🖕)/iu, severity: 1 },
];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "€": "e" };
const HOMOGLYPH: Record<string, string> = { "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ѕ": "s", "ԁ": "d", "ɡ": "g", "ο": "o", "α": "a", "ε": "e" };

/** Two readings of the text: letters repeated 3+ times squeezed to two ("fuuuck" -> "fuuck") and to one ("fuuuck" -> "fuck"). */
export const norm = (t: string, keep: 1 | 2 = 2) =>
  t
    .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "")
    .toLowerCase()
    .replace(/[аеорсухіѕԁɡοαε]/g, (c) => HOMOGLYPH[c] ?? c)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0134-57@$!€]/g, (c) => LEET[c] ?? c)
    .replace(/([a-z])\1{2,}/g, keep === 2 ? "$1$1" : "$1");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const reFor = (term: string) => {
  const letters = term.split("").map((c) => (c === " " ? "[\\s\\W_]{1,3}" : escape(c)));
  // letters may be separated by up to 2 symbols or spaces ("f.u.c.k"), and common endings are allowed ("fucking", "idiots")
  const body = term.length >= 4 && !term.includes(" ") ? letters.join("[\\W_]{0,2}") : letters.join("");
  return new RegExp(`(?<![a-z])${body}(?:s|es|ed|ing|er|ers|y)?(?![a-z])`, "i");
};
const stripAccents = (w: string) => w.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim();

// Ordinary words that must never be a dictionary entry on their own: they would flag nearly every message.
// (Offensive PHRASES that contain them, like "you will die", are fine.)
export const STOP_WORDS = new Set(
  "a about after again all also am an and any are as at be because been before being but by can come could did do does done for from get go going good got had has have he her here him his how i if in into is it its just kill know let like make me more most my no not now of off on one only or our out over person said say see she should so some than that the their them then there these they thing this those time to too up us use want wants was way we well were what when where which who why will with would yes you your die beat deal find finish destroy head child sense nothing nobody dey na o oga ke ni".split(" "),
);
export const isTooCommon = (w: string) => !w.includes(" ") && STOP_WORDS.has(w.trim().toLowerCase());

export type Matcher = { rows: { row: Row; re: RegExp }[] };
export const buildMatcher = (rows: Row[]): Matcher => ({ rows: rows.filter((r) => r.word.trim().length >= 2 && !isTooCommon(r.word)).map((row) => ({ row, re: reFor(stripAccents(row.word)) })) });

const DISCUSSION = /\b(the word|a word|word called|meaning of|means|what does|what is|define|definition|is an insult|is a swear|is rude|is offensive|is vulgar|bad word|swear word|curse word|insulting word|someone (called|said)|he (called|said)|she (called|said)|they (called|said)|called me|told me|why (do|did|is|are)|not allowed to say|should not say|should never say|don'?t say|do not say|stop saying|reported|report)\b/;
const LAUGH = /(😂|🤣|😹|\blol\b|\blmao\b|\bhaha+\b|\bhehe+\b|\bjk\b|\bjoking\b)/i;
const TARGET = /\b(you|u|ur|your|youre|ya|ure|una|unu|oga)\b/;

/** Is the offensive word inside quotation marks (somebody else's words)? */
function quoted(text: string, re: RegExp): boolean {
  const flat = text.toLowerCase();
  const m = re.exec(norm(flat, 2));
  if (!m) return false;
  const before = text.slice(0, Math.min(text.length, m.index)).match(/["“”]/g)?.length ?? 0;
  return before % 2 === 1;
}

export function assessText(matcher: Matcher, text: string, opts: { quiet?: Set<string> } = {}): Verdict | null {
  if (!text || text.length < 2) return null;
  const n = norm(text, 2);
  const m = norm(text, 1);
  const hits = new Map<string, Row>();
  const hitRe: RegExp[] = [];
  for (const { row, re } of matcher.rows) {
    if (!(re.test(n) || re.test(m))) continue;
    if (opts.quiet?.has(row.word) && (row.category === "profanity" || row.category === "insult") && row.severity <= 2) continue; // learned: usually harmless
    hits.set(row.word, row);
    hitRe.push(re);
  }
  for (const p of PATTERNS)
    if (p.re.test(n) || p.re.test(m)) hits.set(p.label, { word: p.label, category: p.cat, severity: 3, action: p.cat === "scam" ? "flag" : "escalate", language: "any" });
  for (const e of RAW_EMOJI)
    if (e.re.test(text)) hits.set(e.label, { word: e.label, category: "insult", severity: e.severity, action: e.severity === 2 ? "flag" : "warn", language: "any" });
  if (!hits.size) return null;

  const rows = [...hits.values()];
  const serious = rows.some((r) => r.category === "threat" || r.category === "selfharm");
  let score = 0;
  for (const r of rows) score += r.severity === 3 ? 5 : r.severity === 2 ? 2.5 : 1;
  const targeted = TARGET.test(n);
  if (targeted) score *= 1.5; // aimed at a person is worse than swearing in general
  const letters = text.replace(/[^a-zA-Z]/g, "");
  const shouting = letters.length >= 8 && letters.replace(/[^A-Z]/g, "").length / letters.length > 0.7;
  if (shouting) score += 1;
  if (rows.length >= 3) score += 1;

  let severity = Math.max(...rows.map((r) => r.severity), score >= 6 ? 3 : score >= 3 ? 2 : 1) as 1 | 2 | 3;
  const notes: string[] = [];
  if (targeted) notes.push("aimed at a person");
  if (shouting) notes.push("shouting");
  if (rows.length >= 3) notes.push("several offensive terms");

  // Context: someone quoting or discussing a word, or joking, is not the same as abusing a person.
  const talkingAbout = !serious && (DISCUSSION.test(n) || hitRe.some((re) => quoted(text, re)));
  const joking = !serious && LAUGH.test(text) && severity < 3;
  if (talkingAbout) {
    severity = 1;
    notes.push("quoted or being discussed");
  } else if (joking && severity > 1) {
    severity = (severity - 1) as 1 | 2 | 3;
    notes.push("looks like a joke");
  }

  const derived: Action = serious && !talkingAbout ? "escalate" : severity === 3 ? "hide" : severity === 2 ? "flag" : "warn";
  const asked = FROM_RANK[Math.max(...rows.map((r) => RANK[r.action]))];
  const action: Action = talkingAbout || joking ? derived : RANK[asked] > RANK[derived] ? asked : derived;

  const top = [...rows].sort((a, b) => b.severity - a.severity || CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category))[0];
  return {
    terms: [...hits.keys()],
    category: top.category,
    severity,
    action,
    score: Math.round(score * 10) / 10,
    note: notes.join(", "),
    urgent: action === "escalate",
    contextual: talkingAbout,
    languages: [...new Set(rows.map((r) => r.language ?? "any"))],
  };
}
