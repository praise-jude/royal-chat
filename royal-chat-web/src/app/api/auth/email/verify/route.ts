import { randomInt } from "node:crypto";
import { clientIp, createSession, fail, json, readJson, sessionCookie, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { checkEmailCode, normalizeEmail } from "@/server/emailcode";
import { rewardInvite } from "@/server/gifts";

// Sign up with an email, step 2: the emailed code is right, so create the account (email already proven) and sign in.
export async function POST(req: Request) {
  const body = await readJson(req);
  const email = normalizeEmail(body?.email);
  const code = String(body?.code ?? "").trim();
  if (!email || !/^[0-9]{6}$/.test(code)) return fail("Enter the 6-digit code from your email.");
  if (tooMany(`email-ver:${clientIp(req)}`, 30) || tooMany(`email-ver-id:${email}`, 12)) return fail("Too many attempts. Try again later.", 429);
  const p = await checkEmailCode(email, "signup", code);
  if (!p || typeof p.passwordHash !== "string") return fail("That code is wrong or has expired.", 401);

  const base = email.split("@")[0].replace(/[^a-z0-9._]/g, "").slice(0, 22).padEnd(3, "0") || "user000";
  for (let attempt = 0; attempt < 6; attempt++) {
    const username = attempt > 0 ? `${base.slice(0, 25)}${randomInt(100, 9999)}` : base;
    try {
      const { rows } = await pool.query("INSERT INTO users (username, display_name, password_hash, email, email_verified) VALUES ($1, $2, $3, $4, true) RETURNING id", [username, String(p.displayName ?? "Member").slice(0, 60), p.passwordHash, email]);
      if (typeof p.ref === "string" && p.ref) void rewardInvite(rows[0].id, p.ref).catch(() => {});
      const token = await createSession(rows[0].id, req.headers.get("user-agent"));
      return json({ token, user: { id: rows[0].id, username, displayName: p.displayName } }, 201, { "Set-Cookie": sessionCookie(token) });
    } catch (e) {
      const err = e as { code?: string; constraint?: string };
      if (err.code !== "23505") throw e;
      if (err.constraint?.includes("email")) return fail("That email is already registered. Log in instead.", 409);
    }
  }
  return fail("Couldn't create the account. Try again.", 500);
}
