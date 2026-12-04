import { clientIp, createSession, fail, hashPassword, json, readJson, sessionCookie, tooMany } from "@/server/auth";
import { randomInt } from "node:crypto";
import { pool } from "@/server/db";
import { rewardInvite } from "@/server/gifts";

export async function POST(req: Request) {
  if (tooMany(`reg:${clientIp(req)}`, 10)) return fail("Too many attempts. Try again later.", 429);
  const body = await readJson(req);
  if (!body) return fail("Send JSON.");

  // The first box takes a username or an email address. With an email we make the username for them.
  const raw = String(body.username ?? body.email ?? "").trim().toLowerCase();
  const email = raw.includes("@") ? raw : null;
  if (email) return fail("Sign-up with an email now needs a code we send to it. Update the app, or use the website.", 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Enter a valid email address.");
  if (email && email.length > 254) return fail("That email address is too long.");
  const base = email ? (email.split("@")[0].replace(/[^a-z0-9._]/g, "").slice(0, 22).padEnd(3, "0") || "user000") : raw;
  const displayName = String(body.displayName ?? "").trim();
  const password = String(body.password ?? "");
  if (!email && !/^[a-z0-9._]{3,30}$/.test(base)) return fail("Username: 3-30 letters, numbers, dots or underscores. Or use your email address.");
  if (displayName.length < 1 || displayName.length > 60) return fail("Display name must be 1-60 characters.");
  if (password.length < 8 || password.length > 200) return fail("Password must be at least 8 characters.");

  const hash = await hashPassword(password);
  for (let attempt = 0; attempt < 6; attempt++) {
    const username = email && attempt > 0 ? `${base.slice(0, 25)}${randomInt(100, 9999)}` : base;
    try {
      const { rows } = await pool.query("INSERT INTO users (username, display_name, password_hash, email) VALUES ($1, $2, $3, $4) RETURNING id", [username, displayName, hash, email]);
      if (typeof body.ref === "string" && body.ref) void rewardInvite(rows[0].id, body.ref).catch(() => {});
      const token = await createSession(rows[0].id, req.headers.get("user-agent"));
      return json({ token, user: { id: rows[0].id, username, displayName } }, 201, { "Set-Cookie": sessionCookie(token) });
    } catch (e) {
      const err = e as { code?: string; constraint?: string };
      if (err.code !== "23505") throw e;
      if (err.constraint?.includes("email")) return fail("That email is already registered. Log in instead.", 409);
      if (!email) return fail("That username is taken.", 409);
      // a generated username collided: try again with a number added
    }
  }
  return fail("Couldn't create the account. Try again.", 500);
}
