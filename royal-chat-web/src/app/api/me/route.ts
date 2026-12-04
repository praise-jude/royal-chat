import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { moderate, postingBlock } from "@/server/moderation";
import { maskPhone } from "@/server/phone";
import { DEFAULTS, cleanSettings, isPremium, premiumOf } from "@/server/settings";

async function profile(id: string) {
  const r = (await pool.query("SELECT id, username, display_name, about, avatar_v, verified, is_admin, phone, read_receipts, show_last_seen, findable, to_char(birthday, 'YYYY-MM-DD') AS birthday, gender, show_birthday, language, premium_until, settings, auto_reply, password_hash IS NOT NULL AS has_password, email, email_verified FROM users WHERE id = $1", [id])).rows[0];
  return {
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    about: r.about ?? "",
    avatarV: r.avatar_v as number,
    verified: r.verified as boolean,
    isAdmin: r.is_admin as boolean,
    phoneHint: r.phone ? maskPhone(r.phone) : null,
    hasPassword: r.has_password as boolean,
    emailHint: r.email ? String(r.email).replace(/^(.{2}).*(@.*)$/, "$1•••$2") : null,
    emailVerified: !!r.email_verified,
    readReceipts: r.read_receipts as boolean,
    showLastSeen: r.show_last_seen as boolean,
    findable: r.findable as boolean,
    birthday: (r.birthday as string | null) ?? "",
    gender: (r.gender as string | null) ?? "",
    showBirthday: r.show_birthday as boolean,
    language: r.language as string,
    premium: isPremium(r.premium_until),
    premiumUntil: r.premium_until as string | null,
    settings: { ...DEFAULTS, ...(r.settings ?? {}) },
    autoReply: { mode: "off", text: "", rules: [], ...(r.auto_reply ?? {}) },
  };
}

export async function GET(req: Request) {
  const user = await getUser(req);
  return user ? json({ user: await profile(user.id) }) : fail("Not signed in.", 401);
}

// Edit my display name and "about" line.
export async function PATCH(req: Request) {
  let warning: string | undefined;
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  if (!b) return fail("Send JSON.");
  if (b.username !== undefined) {
    const u = String(b.username).trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9._]{3,30}$/.test(u)) return fail("Username: 3-30 letters, numbers, dots or underscores.");
    try {
      await pool.query("UPDATE users SET username = $2 WHERE id = $1", [me.id, u]);
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return fail("That username is taken. Try another.", 409);
      throw e;
    }
  }
  if (b.displayName !== undefined) {
    const n = String(b.displayName).trim();
    if (n.length < 1 || n.length > 60) return fail("Name must be 1-60 characters.");
    const blocked = await postingBlock(me.id);
    if (blocked) return fail(blocked, 403);
    await pool.query("UPDATE users SET display_name = $2 WHERE id = $1", [me.id, n]);
    const g = await moderate(me.id, "profile", n, { ref: `name:${n.toLowerCase()}` });
    warning ||= g.warning;
  }
  if (b.about !== undefined) {
    const a = String(b.about).trim();
    if (a.length > 140) return fail("About must be at most 140 characters.");
    await pool.query("UPDATE users SET about = $2 WHERE id = $1", [me.id, a || null]);
    if (a) {
      const blocked = await postingBlock(me.id);
      if (blocked) return fail(blocked, 403);
      const g = await moderate(me.id, "profile", a, { ref: `about:${a.toLowerCase().slice(0, 60)}` });
      warning ||= g.warning;
    }
  }
  if (typeof b.readReceipts === "boolean") await pool.query("UPDATE users SET read_receipts = $2 WHERE id = $1", [me.id, b.readReceipts]);
  if (b.birthday !== undefined) {
    const v = String(b.birthday).trim();
    if (v && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) || new Date(v) > new Date() || v < "1900-01-01")) return fail("Enter a valid birthday.");
    await pool.query("UPDATE users SET birthday = $2 WHERE id = $1", [me.id, v || null]);
  }
  if (b.gender !== undefined) {
    if (b.gender !== "" && b.gender !== null && b.gender !== "male" && b.gender !== "female") return fail("Choose male or female.");
    await pool.query("UPDATE users SET gender = $2 WHERE id = $1", [me.id, b.gender || null]);
  }
  if (typeof b.showBirthday === "boolean") await pool.query("UPDATE users SET show_birthday = $2 WHERE id = $1", [me.id, b.showBirthday]);
  if (b.language !== undefined) {
    if (!["en", "fr", "es", "pt", "ha", "yo", "ig", "pcm"].includes(String(b.language))) return fail("That language isn't available yet.");
    await pool.query("UPDATE users SET language = $2 WHERE id = $1", [me.id, b.language]);
  }
  if (b.settings && typeof b.settings === "object") {
    const cur = (await pool.query("SELECT settings FROM users WHERE id = $1", [me.id])).rows[0]?.settings ?? {};
    await pool.query("UPDATE users SET settings = $2 WHERE id = $1", [me.id, JSON.stringify(cleanSettings(b.settings as Record<string, unknown>, cur))]);
  }
  if (b.autoReply && typeof b.autoReply === "object") {
    const a = b.autoReply as Record<string, unknown>;
    const mode = ["off", "away", "rules", "ai"].includes(String(a.mode)) ? String(a.mode) : "off";
    if ((mode === "rules" || mode === "ai") && !(await premiumOf(me.id))) return fail("Smart replies are part of Royal Premium. The simple away message is free.", 402);
    const rules = (Array.isArray(a.rules) ? a.rules : []).slice(0, 20).map((r) => ({ when: String((r as { when?: string }).when ?? "").toLowerCase().trim().slice(0, 40), reply: String((r as { reply?: string }).reply ?? "").trim().slice(0, 500) })).filter((r) => r.when && r.reply);
    const value = { mode, text: String(a.text ?? "").trim().slice(0, 500), rules };
    await pool.query("UPDATE users SET auto_reply = $2 WHERE id = $1", [me.id, JSON.stringify(value)]);
  }
  if (typeof b.findable === "boolean") await pool.query("UPDATE users SET findable = $2 WHERE id = $1", [me.id, b.findable]);
  if (typeof b.showLastSeen === "boolean") await pool.query("UPDATE users SET show_last_seen = $2 WHERE id = $1", [me.id, b.showLastSeen]);
  return json({ user: await profile(me.id), warning });
}
