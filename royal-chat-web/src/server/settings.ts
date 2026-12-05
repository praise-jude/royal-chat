import { pool } from "./db";

export type Settings = {
  sounds: boolean; // beep for new messages while the app is open
  previews: boolean; // show message text in notifications
  muteAll: boolean;
  quietOn: boolean; // quiet hours
  quietFrom: string; // "22:00"
  quietTo: string; // "07:00"
  tzOffset: number; // minutes east of UTC, sent by the app
  fontSize: "small" | "normal" | "large";
  callsFrom: "everyone" | "friends" | "nobody"; // who may ring me
  videoCalls: boolean; // allow incoming video calls
  // How I like to watch lives (kept with my account so it follows me to every device)
  liveSfx: boolean; // play sound effects
  liveMusic: boolean; // play the host's shared background music
  liveEmojiAnim: boolean; // floating emoji reactions
  liveGiftAnim: boolean; // gift animations
  liveReduceMotion: boolean;
  liveHideChat: boolean;
  liveSaver: boolean; // data saver
};
export const DEFAULTS: Settings = { sounds: true, previews: true, muteAll: false, quietOn: false, quietFrom: "22:00", quietTo: "07:00", tzOffset: 60, fontSize: "normal", callsFrom: "everyone", videoCalls: true, liveSfx: true, liveMusic: true, liveEmojiAnim: true, liveGiftAnim: true, liveReduceMotion: false, liveHideChat: false, liveSaver: false };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Keeps only known settings with valid values, merged over what is stored. */
export function cleanSettings(input: Record<string, unknown>, current: Partial<Settings> = {}): Settings {
  const s: Settings = { ...DEFAULTS, ...current };
  for (const k of ["sounds", "previews", "muteAll", "quietOn", "videoCalls", "liveSfx", "liveMusic", "liveEmojiAnim", "liveGiftAnim", "liveReduceMotion", "liveHideChat", "liveSaver"] as const) if (typeof input[k] === "boolean") s[k] = input[k] as boolean;
  if (typeof input.quietFrom === "string" && HHMM.test(input.quietFrom)) s.quietFrom = input.quietFrom;
  if (typeof input.quietTo === "string" && HHMM.test(input.quietTo)) s.quietTo = input.quietTo;
  if (typeof input.tzOffset === "number" && Math.abs(input.tzOffset) <= 14 * 60) s.tzOffset = Math.round(input.tzOffset);
  if (input.fontSize === "small" || input.fontSize === "normal" || input.fontSize === "large") s.fontSize = input.fontSize;
  if (input.callsFrom === "everyone" || input.callsFrom === "friends" || input.callsFrom === "nobody") s.callsFrom = input.callsFrom;
  return s;
}

/** True when this person should not get a push right now (muted everything, or inside their quiet hours). */
export function quietNow(s: Partial<Settings>, now = new Date()): boolean {
  const c = { ...DEFAULTS, ...s };
  if (c.muteAll) return true;
  if (!c.quietOn) return false;
  const local = new Date(now.getTime() + c.tzOffset * 60_000);
  const mins = local.getUTCHours() * 60 + local.getUTCMinutes();
  const [fh, fm] = c.quietFrom.split(":").map(Number);
  const [th, tm] = c.quietTo.split(":").map(Number);
  const from = fh * 60 + fm;
  const to = th * 60 + tm;
  return from <= to ? mins >= from && mins < to : mins >= from || mins < to;
}

export const isPremium = (until: string | Date | null | undefined) => !!until && new Date(until).getTime() > Date.now();

export async function premiumOf(userId: string): Promise<boolean> {
  const r = (await pool.query("SELECT premium_until FROM users WHERE id = $1", [userId])).rows[0];
  return isPremium(r?.premium_until);
}
