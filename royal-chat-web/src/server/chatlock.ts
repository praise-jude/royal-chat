import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { currentSessionId, fail } from "@/server/auth";
import { pool } from "@/server/db";

export const UNLOCK_MINUTES = 10;

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  return `s1:${salt.toString("hex")}:${scryptSync(pin, salt, 32).toString("hex")}`;
}
export function checkPin(pin: string, stored: string | null): boolean {
  const [v, salt, hash] = (stored ?? "").split(":");
  if (v !== "s1" || !salt || !hash) return false;
  const a = scryptSync(pin, Buffer.from(salt, "hex"), 32);
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
export const validPin = (pin: unknown): pin is string => typeof pin === "string" && /^\d{4,8}$/.test(pin);

/** Is this session currently unlocked for locked chats? */
export async function sessionUnlocked(req: Request): Promise<boolean> {
  const sid = currentSessionId(req);
  if (!sid) return false;
  const r = await pool.query("SELECT lock_until > now() AS ok FROM sessions WHERE token_hash = $1", [sid]);
  return !!r.rows[0]?.ok;
}

/** A response to return when this chat is locked and the session hasn't been unlocked, otherwise null. */
export async function lockedResponse(req: Request, convId: string, userId: string): Promise<Response | null> {
  const r = await pool.query("SELECT locked FROM conversation_members WHERE conversation_id = $1 AND user_id = $2", [convId, userId]);
  if (!r.rows[0]?.locked) return null;
  if (await sessionUnlocked(req)) return null;
  return fail("This chat is locked. Enter your chat PIN to open it.", 423);
}
