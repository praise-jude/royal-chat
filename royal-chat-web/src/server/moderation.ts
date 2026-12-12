import { pool } from "./db";
import { SEED } from "@/lib/guardSeed";
import { assessText, buildMatcher, type Matcher, type Verdict } from "@/lib/guardEngine";
import { notifyUsers } from "./notify";

// Royalman Safety: automatic screening of PUBLIC content only: statuses, live chat, profiles, community posts and
// business listings (and, when they are built, social posts, comments and Reels captions).
// Private chats (one-to-one and groups) are NEVER scanned by the server. Their only moderation is when a member
// reports a message. The word list lives in the `blocked_words` table and is managed in the Safety Centre.
// A match never bans anyone automatically: it warns, flags for review, hides, escalates, and (for repeated abuse)
// temporarily restricts posting. Context (quotes, discussion, jokes) lowers the severity.

export type { Verdict };
export type Source = "message" | "status" | "live" | "profile" | "community" | "business" | "post" | "comment";

let matcher: { at: number; m: Matcher } = { at: 0, m: buildMatcher(SEED) };
async function getMatcher(): Promise<Matcher> {
  if (Date.now() - matcher.at < 60_000) return matcher.m;
  try {
    const { rows } = await pool.query("SELECT word, language, category, severity, action FROM blocked_words WHERE is_active");
    matcher = { at: Date.now(), m: buildMatcher(rows) };
  } catch {
    matcher.at = Date.now() - 50_000; // keep the last good list and retry soon
  }
  return matcher.m;
}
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
/** Call after the dictionary or the learned words change, so the change takes effect straight away. */
export const refreshWords = () => {
  matcher.at = 0;
  learned.at = 0;
};

export async function assess(text: string): Promise<Verdict | null> {
  return assessText(await getMatcher(), text, { quiet: await quietTerms() });
}

async function guardSettings(): Promise<{ autoSuspend: boolean; threshold: number }> {
  try {
    const v = (await pool.query("SELECT value FROM platform_settings WHERE key = 'guard'")).rows[0]?.value;
    return { autoSuspend: v?.autoSuspend === true, threshold: Math.min(20, Math.max(1, Number(v?.threshold) || 3)) };
  } catch {
    return { autoSuspend: false, threshold: 3 };
  }
}

const RESTRICT_MINUTES = 60;

/** When someone is temporarily blocked from posting publicly, the message to show them; otherwise null. */
export async function postingBlock(userId: string): Promise<string | null> {
  const r = (await pool.query("SELECT restricted_until FROM users WHERE id = $1 AND restricted_until > now()", [userId])).rows[0];
  if (!r) return null;
  const t = new Date(r.restricted_until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `You can't post publicly until ${t} because of repeated abusive language. Chats still work. Please keep Royal Chat respectful.`;
}

async function setHidden(source: Source, ref: string | undefined, hidden: boolean) {
  if (!ref || !/^\d+$/.test(ref)) return;
  if (source === "status") await pool.query("UPDATE statuses SET hidden = $2 WHERE id = $1", [ref, hidden]);
  else if (source === "post") await pool.query("UPDATE posts SET hidden = $2 WHERE id = $1", [ref, hidden]);
  else if (source === "comment") await pool.query("UPDATE post_comments SET hidden = $2 WHERE id = $1", [ref, hidden]);
  else if (source === "community") await pool.query("UPDATE community_posts SET hidden = $2 WHERE id = $1", [ref, hidden]);
}
/** Put hidden content back (an admin decided it was fine). */
export const restoreContent = (source: Source, ref: string | undefined) => setHidden(source, ref, false).catch(() => {});

export type Outcome = { warning?: string; hidden?: boolean; restrictedUntil?: string };

/** Screens public text. Never throws and never blocks the request; returns what the person should be told. */
export async function moderate(userId: string, source: Source, text: string, opts: { conversationId?: string; ref?: string } = {}): Promise<Outcome> {
  try {
    const v = await assess(text);
    void pool.query("INSERT INTO guard_daily (day, scanned, flagged) VALUES (current_date, 1, $1) ON CONFLICT (day) DO UPDATE SET scanned = guard_daily.scanned + 1, flagged = guard_daily.flagged + $1", [v ? 1 : 0]).catch(() => {});
    if (!v) return {};
    const hide = v.action === "hide" || v.action === "escalate";
    // Mild profanity and quoted/discussed words only warn: they are kept for the record but don't fill the review queue.
    const quiet = v.severity === 1 && v.action === "warn";
    const ins = await pool.query(
      `INSERT INTO flags (user_id, source, conversation_id, ref, excerpt, terms, category, severity, score, note, status, urgent, hidden, counts, action)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) ON CONFLICT DO NOTHING RETURNING id`,
      [userId, source, opts.conversationId ?? null, opts.ref ?? null, text.slice(0, 240), v.terms, v.category, v.severity, v.score, v.note || null, quiet ? "reviewed" : "open", v.urgent, hide, !v.contextual, v.action],
    );
    const out: Outcome = {};
    if (!v.contextual) out.warning = hide ? "Your post was hidden and sent to our safety team." : v.action === "flag" ? "Your post was sent for review because it may break our rules. Please keep Royal Chat respectful." : "Please keep Royal Chat respectful.";
    if (!ins.rowCount) return out;
    if (hide) {
      await setHidden(source, opts.ref, true);
      out.hidden = true;
    }
    if (v.urgent) {
      const admins = (await pool.query("SELECT id FROM users WHERE is_admin AND NOT suspended")).rows.map((r) => r.id as string);
      if (admins.length) void notifyUsers(admins, "🚨 Urgent safety review", `${v.category}: “${text.slice(0, 80)}”`, "", false).catch(() => {});
    }
    if (v.contextual) return out;

    // Repeated abuse: temporarily stop public posting (never a ban). Admins are exempt.
    const rep = (await pool.query("SELECT count(*) FILTER (WHERE severity >= 2)::int AS serious, count(*)::int AS total FROM flags WHERE user_id = $1 AND counts AND created_at > now() - interval '1 hour'", [userId])).rows[0];
    if (rep.serious >= 3 || rep.total >= 5) {
      const r = await pool.query("UPDATE users SET restricted_until = now() + make_interval(mins => $2) WHERE id = $1 AND NOT is_admin AND (restricted_until IS NULL OR restricted_until < now()) RETURNING restricted_until", [userId, RESTRICT_MINUTES]);
      if (r.rowCount) {
        out.restrictedUntil = r.rows[0].restricted_until;
        out.warning = `You've been temporarily restricted from posting publicly for ${RESTRICT_MINUTES} minutes because of repeated abusive language. Chats still work.`;
        await pool.query("INSERT INTO admin_log (admin_id, action, target_id, detail) VALUES (NULL, 'guard-restrict', $1, $2)", [userId, `${rep.total} flags in 1 hour`]);
      }
    }
    // Optional, off by default: an admin can let the guard suspend people who keep sending serious abuse.
    if (v.severity === 3) {
      const s = await guardSettings();
      if (s.autoSuspend) {
        const n = (await pool.query("SELECT count(*)::int AS n FROM flags WHERE user_id = $1 AND severity = 3 AND counts AND created_at > now() - interval '24 hours'", [userId])).rows[0].n;
        if (n >= s.threshold) {
          const done = await pool.query("UPDATE users SET suspended = true WHERE id = $1 AND NOT suspended AND NOT is_admin RETURNING id", [userId]);
          if (done.rowCount) {
            await pool.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
            await pool.query("INSERT INTO admin_log (admin_id, action, target_id, detail) VALUES (NULL, 'guard-suspend', $1, $2)", [userId, `${n} serious flags in 24 hours`]);
          }
        }
      }
    }
    return out;
  } catch {
    return {}; /* moderation must never break posting */
  }
}
