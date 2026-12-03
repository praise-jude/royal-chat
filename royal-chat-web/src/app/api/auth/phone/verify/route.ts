import { randomBytes, timingSafeEqual } from "node:crypto";
import { createSession, fail, json, readJson, sessionCookie } from "@/server/auth";
import { pool } from "@/server/db";
import { rewardInvite } from "@/server/gifts";
import { hashCode, normalizePhone } from "@/server/phone";
import { checkVerify, verifyMode } from "@/server/sms";

// Step 2: check the code. Existing numbers are logged in; new numbers become accounts (a display name is required).
export async function POST(req: Request) {
  if (!process.env.OTP_SECRET) return fail("Phone sign-up isn't available yet.", 503);
  const body = await readJson(req);
  const phone = normalizePhone(body?.phone);
  const code = String(body?.code ?? "").trim();
  const displayName = String(body?.displayName ?? "").trim();
  if (!phone || !/^[0-9]{6}$/.test(code)) return fail("Enter the 6-digit code.");

  // Twilio Verify checks the code. Once approved, remember it locally so a new number can add its name without a second code.
  if (verifyMode()) {
    const h = hashCode(phone, code);
    const have = (await pool.query("SELECT 1 FROM phone_codes WHERE phone = $1 AND code_hash = $2 AND expires_at > now()", [phone, h])).rowCount;
    if (!have && (await checkVerify(phone, code))) {
      await pool.query(
        `INSERT INTO phone_codes (phone, code_hash, expires_at, attempts, sent_count, window_start, last_sent)
         VALUES ($1, $2, now() + interval '10 minutes', 0, 1, now(), now())
         ON CONFLICT (phone) DO UPDATE SET code_hash = $2, expires_at = now() + interval '10 minutes', attempts = 0`,
        [phone, h],
      );
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = (await client.query("SELECT code_hash, expires_at, attempts FROM phone_codes WHERE phone = $1 FOR UPDATE", [phone])).rows[0];
    if (!row || new Date(row.expires_at) < new Date()) {
      await client.query("ROLLBACK");
      return fail("That code has expired. Ask for a new one.", 410);
    }
    if (row.attempts >= 5) {
      await client.query("ROLLBACK");
      return fail("Too many wrong attempts. Ask for a new code.", 429);
    }
    const a = Buffer.from(hashCode(phone, code), "hex");
    const b = Buffer.from(row.code_hash, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await client.query("UPDATE phone_codes SET attempts = attempts + 1 WHERE phone = $1", [phone]);
      await client.query("COMMIT");
      return fail("Wrong code.", 401);
    }

    let user = (await client.query("SELECT id, username, display_name FROM users WHERE phone = $1", [phone])).rows[0];
    const isNew = !user;
    if (!user) {
      // New number: keep the code valid until they supply a name, so they don't have to request another.
      if (displayName.length < 1 || displayName.length > 60) {
        await client.query("ROLLBACK");
        return json({ error: "Tell us your name to finish creating your account.", needsName: true }, 422);
      }
      const username = `u${randomBytes(5).toString("hex")}`;
      user = (
        await client.query("INSERT INTO users (username, display_name, phone) VALUES ($1, $2, $3) RETURNING id, username, display_name", [
          username,
          displayName,
          phone,
        ])
      ).rows[0];
    }
    await client.query("DELETE FROM phone_codes WHERE phone = $1", [phone]);
    await client.query("COMMIT");
    if (isNew && typeof body?.ref === "string" && body.ref) void rewardInvite(user.id, body.ref).catch(() => {});

    const token = await createSession(user.id, req.headers.get("user-agent"));
    return json({ token, user: { id: user.id, username: user.username, displayName: user.display_name } }, 200, {
      "Set-Cookie": sessionCookie(token),
    });
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
