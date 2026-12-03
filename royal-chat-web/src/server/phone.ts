import { createHmac, timingSafeEqual } from "node:crypto";
import { pool } from "./db";
import { randomInt } from "node:crypto";
import { checkVerify, sendSms, startVerify, verifyMode } from "./sms";

export const hashCode = (phone: string, code: string) =>
  createHmac("sha256", process.env.OTP_SECRET ?? "").update(`${phone}:${code}`).digest("hex");

// Accepts "+234 801 234 5678" style input; returns E.164 (+ and 8-15 digits) or null.
export const normalizePhone = (raw: unknown): string | null => {
  let p = String(raw ?? "").replace(/[\s().-]/g, "");
  if (/^0[789][01][0-9]{8}$/.test(p)) p = "+234" + p.slice(1); // Nigerian local format, e.g. 0805 377 4667
  return /^\+[1-9][0-9]{7,14}$/.test(p) ? p : null;
};

/** Checks a texted code for a number and uses it up. Works with Twilio Verify or with our own stored codes. */
export async function consumePhoneCode(phone: string, code: string): Promise<boolean> {
  const h = hashCode(phone, code);
  const row = (await pool.query("SELECT code_hash, expires_at, attempts FROM phone_codes WHERE phone = $1", [phone])).rows[0];
  const localOk = !!row && new Date(row.expires_at) > new Date() && row.attempts < 5 && row.code_hash.length === h.length && timingSafeEqual(Buffer.from(h, "hex"), Buffer.from(row.code_hash, "hex"));
  if (localOk || (verifyMode() && (await checkVerify(phone, code)))) {
    await pool.query("DELETE FROM phone_codes WHERE phone = $1", [phone]);
    return true;
  }
  if (row) await pool.query("UPDATE phone_codes SET attempts = attempts + 1 WHERE phone = $1", [phone]);
  return false;
}

export const maskPhone = (p: string) => p.slice(0, 4) + "•••" + p.slice(-3);

/** Texts a fresh 6-digit code to a number (Twilio Verify or our own sender). Throws if the text could not be sent. */
export async function sendPhoneCode(phone: string): Promise<void> {
  if (verifyMode()) return startVerify(phone);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await pool.query(
    `INSERT INTO phone_codes (phone, code_hash, expires_at, attempts, sent_count, window_start, last_sent)
     VALUES ($1, $2, now() + interval '10 minutes', 0, 1, now(), now())
     ON CONFLICT (phone) DO UPDATE SET code_hash = $2, expires_at = now() + interval '10 minutes', attempts = 0, last_sent = now()`,
    [phone, hashCode(phone, code)],
  );
  try {
    await sendSms(phone, `Your Royal Chat code is ${code}. It expires in 10 minutes. Never share it.`);
  } catch (e) {
    await pool.query("DELETE FROM phone_codes WHERE phone = $1", [phone]);
    throw e;
  }
}

/** Finds the account for a username or phone number that has a recovery phone on file. */
export async function accountForReset(identifier: string): Promise<{ id: string; phone: string } | null> {
  const phone = normalizePhone(identifier);
  const r = phone
    ? await pool.query("SELECT id, phone FROM users WHERE phone = $1", [phone])
    : await pool.query("SELECT id, phone FROM users WHERE username = $1 AND phone IS NOT NULL", [identifier.trim().toLowerCase()]);
  return r.rows[0] ?? null;
}
