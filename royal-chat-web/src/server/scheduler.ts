import { unlink } from "node:fs/promises";
import path from "node:path";
import { pool } from "./db";
import { isBlocked, membership, otherMembers, purgeExpired } from "./conv";
import { moderate } from "./moderation";
import { notifyMembers, notifyUsers } from "./notify";

// Sends scheduled messages when their time comes. Runs inside the server process; it is started on the first
// request after a restart and immediately sends anything that became due while the server was down.
const g = globalThis as unknown as { __sched?: ReturnType<typeof setInterval>; __cleaned?: number };

async function sendReminders() {
  const { rows } = await pool.query(
    `UPDATE message_reminders SET status = 'sent'
     WHERE id IN (SELECT id FROM message_reminders WHERE status = 'pending' AND remind_at <= now() ORDER BY remind_at LIMIT 50 FOR UPDATE SKIP LOCKED)
     RETURNING user_id, conversation_id, message_id`,
  );
  for (const r of rows) {
    const m = (await pool.query("SELECT enc, left(body, 100) AS body FROM messages WHERE id = $1 AND deleted_at IS NULL", [r.message_id])).rows[0];
    await notifyUsers([r.user_id], "⏰ Reminder", m ? (m.enc ? "A message you wanted to come back to" : m.body || "A message you wanted to come back to") : "A message you wanted to come back to (it was deleted)", r.conversation_id, false).catch(() => {});
  }
}

async function cleanUploads() {
  const { rows } = await pool.query("DELETE FROM upload_sessions WHERE attachment_id IS NULL AND created_at < now() - interval '24 hours' RETURNING id");
  const dir = process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");
  for (const r of rows) await unlink(path.join(dir, `tmp-${r.id}`)).catch(() => {});
}

async function tick() {
  void sendReminders().catch(() => {});
  if (!g.__cleaned || Date.now() - g.__cleaned > 3_600_000) {
    g.__cleaned = Date.now();
    void cleanUploads().catch(() => {});
  }
  try {
    const { rows } = await pool.query("UPDATE scheduled_messages SET status = 'sent' WHERE id IN (SELECT id FROM scheduled_messages WHERE status = 'pending' AND send_at <= now() ORDER BY send_at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING id, user_id, conversation_id, body, reply_to");
    for (const r of rows) {
      try {
        const mem = await membership(r.conversation_id, r.user_id);
        if (!mem) throw new Error("You are no longer in this chat.");
        if (mem.kind === "direct") {
          const o = (await otherMembers(r.conversation_id, r.user_id))[0];
          if (o && (await isBlocked(r.user_id, o.id))) throw new Error("Blocked.");
        }
        await purgeExpired(r.conversation_id).catch(() => {});
        const enc = /^e2e1:\d+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/.test(r.body);
        if (mem.encrypted !== enc) throw new Error("This chat's encryption changed. Schedule it again.");
        const ins = await pool.query(
          "INSERT INTO messages (conversation_id, sender_id, body, reply_to, expires_at, enc, key_version) VALUES ($1, $2, $3, (SELECT id FROM messages WHERE id = $4 AND conversation_id = $1), CASE WHEN $5::int IS NULL THEN NULL ELSE now() + make_interval(secs => $5::int) END, $6, $7) RETURNING id",
          [r.conversation_id, r.user_id, r.body, r.reply_to, mem.disappearSecs, enc, enc ? Number(r.body.split(":")[1]) : null],
        );
        const me = (await pool.query("SELECT display_name FROM users WHERE id = $1", [r.user_id])).rows[0];
        if (!enc) void moderate(r.user_id, "message", r.body, { conversationId: r.conversation_id, ref: String(ins.rows[0].id) });
        void notifyMembers(r.conversation_id, { id: r.user_id, displayName: me?.display_name ?? "Someone" }, mem.kind === "group" ? (mem.title ?? "Group") : null, enc ? "🔒 New message" : r.body);
      } catch (e) {
        await pool.query("UPDATE scheduled_messages SET status = 'failed', error = $2 WHERE id = $1", [r.id, (e as Error).message.slice(0, 200)]);
      }
    }
  } catch {
    /* try again next tick */
  }
}

export function ensureScheduler() {
  if (g.__sched) return;
  g.__sched = setInterval(tick, 15_000);
  g.__sched.unref?.();
  void tick();
}
