import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pool } from "./db";
import { ensureScheduler } from "./scheduler";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const COOKIE = "rc_session";
const SESSION_DAYS = 30;

export type AuthUser = { id: string; username: string; displayName: string };

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(data, { status, headers });
}

export const fail = (message: string, status = 400) => json({ error: message }, status);

/** Parses a JSON body and insists on the JSON content type (a cheap CSRF guard for cookie sessions). */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (!req.headers.get("content-type")?.includes("application/json")) return null;
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, keyHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: string, userAgent?: string | null): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at, user_agent) VALUES ($1, $2, now() + make_interval(days => $3), $4)",
    [sha256(token), userId, SESSION_DAYS, (userAgent ?? "").slice(0, 300) || null],
  );
  return token;
}

export function sessionCookie(token: string, clear = false) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const age = clear ? 0 : SESSION_DAYS * 86400;
  return `${COOKIE}=${clear ? "" : token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`;
}

function tokenFrom(req: Request): string | null {
  const bearer = req.headers.get("authorization");
  if (bearer?.startsWith("Bearer ")) return bearer.slice(7).trim() || null;
  const m = req.headers.get("cookie")?.match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]+)`));
  return m ? m[1] : null;
}

export async function getUser(req: Request): Promise<AuthUser | null> {
  const token = tokenFrom(req);
  if (!token) return null;
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND NOT u.suspended`,
    [sha256(token)],
  );
  if (!rows[0]) return null;
  touch(rows[0].id);
  ensureScheduler();
  return { id: rows[0].id, username: rows[0].username, displayName: rows[0].display_name };
}

// Every authenticated request doubles as a presence heartbeat ("last seen"), written at most every 20s per user.
const lastTouch = new Map<string, number>();
function touch(userId: string) {
  const now = Date.now();
  if (now - (lastTouch.get(userId) ?? 0) < 20_000) return;
  lastTouch.set(userId, now);
  pool.query("UPDATE users SET last_seen = now() WHERE id = $1", [userId]).catch(() => {});
}

/** Identifier of the session making this request (a hash, never the token itself). */
export function currentSessionId(req: Request): string | null {
  const t = tokenFrom(req);
  return t ? sha256(t) : null;
}

/** Like getUser, but only for admins. */
export async function getAdmin(req: Request): Promise<AuthUser | null> {
  const u = await getUser(req);
  if (!u) return null;
  const r = await pool.query("SELECT is_admin FROM users WHERE id = $1", [u.id]);
  return r.rows[0]?.is_admin ? u : null;
}

export async function audit(adminId: string, action: string, targetId: string | null, detail?: string) {
  await pool.query("INSERT INTO admin_log (admin_id, action, target_id, detail) VALUES ($1, $2, $3, $4)", [adminId, action, targetId, detail?.slice(0, 300) ?? null]);
}

export async function endSession(req: Request) {
  const token = tokenFrom(req);
  if (token) await pool.query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
}

// Tiny in-memory limiter: 8 tries per 10 minutes per key. Resets on restart; fine for a single instance.
const hits = new Map<string, { n: number; reset: number }>();
export function tooMany(key: string, limit = 8): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + 10 * 60_000 });
    return false;
  }
  h.n += 1;
  return h.n > limit;
}

export const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "?";
