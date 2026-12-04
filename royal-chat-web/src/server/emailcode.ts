import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { pool } from "./db";
import { sendCodeEmail } from "./mail";

export type Purpose = "signup" | "login" | "reset" | "addemail";
const hash = (email: string, purpose: Purpose, code: string) => createHmac("sha256", process.env.OTP_SECRET ?? "").update(`${purpose}:${email}:${code}`).digest("hex");

export const normalizeEmail = (raw: unknown): string | null => {
  const e = String(raw ?? "").trim().toLowerCase();
  return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e) ? e : null;
};

/**
 * Makes a fresh 6-digit code for this email and purpose, stores only its hash, and emails it.
 * Limits: one code a minute and five an hour per address. Returns a message if it was refused, otherwise null.
 */
export async function sendEmailCode(email: string, purpose: Purpose, payload?: unknown): Promise<string | null> {
  const prev = (await pool.query("SELECT last_sent, sent_count, window_start FROM email_codes WHERE email = $1 AND purpose = $2", [email, purpose])).rows[0];
  if (prev) {
    const since = Date.now() - new Date(prev.last_sent).getTime();
    if (since < 60_000) return `Wait ${Math.ceil((60_000 - since) / 1000)} seconds before asking for another code.`;
    if (Date.now() - new Date(prev.window_start).getTime() < 3_600_000 && prev.sent_count >= 5) return "Too many codes requested. Try again in an hour.";
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await pool.query(
    `INSERT INTO email_codes (email, purpose, code_hash, expires_at, attempts, sent_count, window_start, last_sent, payload)
     VALUES ($1, $2, $3, now() + interval '10 minutes', 0, 1, now(), now(), $4::jsonb)
     ON CONFLICT (email, purpose) DO UPDATE SET
       code_hash = $3, expires_at = now() + interval '10 minutes', attempts = 0, last_sent = now(),
       payload = COALESCE($4::jsonb, email_codes.payload),
       sent_count = CASE WHEN email_codes.window_start > now() - interval '1 hour' THEN email_codes.sent_count + 1 ELSE 1 END,
       window_start = CASE WHEN email_codes.window_start > now() - interval '1 hour' THEN email_codes.window_start ELSE now() END`,
    [email, purpose, hash(email, purpose, code), payload === undefined ? null : JSON.stringify(payload)],
  );
  try {
    await sendCodeEmail(email, purpose, code);
  } catch {
    await pool.query("DELETE FROM email_codes WHERE email = $1 AND purpose = $2", [email, purpose]);
    throw new Error("send failed");
  }
  return null;
}

/** Checks a code and uses it up. Five wrong tries lock it. Returns the stored payload on success (or {}), or null when wrong. */
export async function checkEmailCode(email: string, purpose: Purpose, code: string, mustMatch?: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const row = (await pool.query("SELECT code_hash, expires_at, attempts, payload FROM email_codes WHERE email = $1 AND purpose = $2", [email, purpose])).rows[0];
  if (!row || new Date(row.expires_at) < new Date() || row.attempts >= 5) return null;
  const a = Buffer.from(hash(email, purpose, code), "hex");
  const b = Buffer.from(row.code_hash, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await pool.query("UPDATE email_codes SET attempts = attempts + 1 WHERE email = $1 AND purpose = $2", [email, purpose]);
    return null;
  }
  const payload = (row.payload as Record<string, unknown> | null) ?? {};
  // A code meant for one account must not be usable (or used up) by anyone else.
  if (mustMatch && Object.entries(mustMatch).some(([k, v]) => payload[k] !== v)) {
    await pool.query("UPDATE email_codes SET attempts = attempts + 1 WHERE email = $1 AND purpose = $2", [email, purpose]);
    return null;
  }
  await pool.query("DELETE FROM email_codes WHERE email = $1 AND purpose = $2", [email, purpose]);
  return payload;
}
