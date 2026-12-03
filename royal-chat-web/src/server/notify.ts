import * as webpush from "web-push";
import { pool } from "./db";
import { memberIds } from "./conv";
import { publish } from "./events";
import { isOnline } from "./typing";

const vapid = process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE;
if (vapid) webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:admin@royalmancloud.com", process.env.VAPID_PUBLIC!, process.env.VAPID_PRIVATE!);

/**
 * Push a new-message alert to everyone in the conversation except the sender, skipping people who are online right now
 * (their open app already shows it). Fire-and-forget: failures never block sending.
 */
export async function notifyUsers(userIds: string[], title: string, text: string, convId: string, call = false) {
  publish(userIds, { type: call ? "call" : "chat", conversationId: convId });
  try {
    const { rows } = await pool.query("SELECT t.kind, t.token, u.last_seen FROM push_tokens t JOIN users u ON u.id = t.user_id WHERE t.user_id = ANY($1)", [userIds]);
    const targets = call ? rows : rows.filter((r) => !isOnline(r.last_seen));
    const expo = targets.filter((t) => t.kind === "expo");
    if (expo.length)
      await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(expo.map((t) => ({ to: t.token, title, body: text, sound: "default", channelId: "messages", data: { conversationId: convId } }))),
      });
    if (vapid)
      await Promise.all(targets.filter((t) => t.kind === "web").map((t) => webpush.sendNotification(JSON.parse(t.token), JSON.stringify({ title, body: text, conversationId: convId }), { TTL: 60 }).catch(() => {})));
  } catch {}
}

export async function notifyMembers(convId: string, sender: { id: string; displayName: string }, groupTitle: string | null, preview: string) {
  try {
    const { rows } = await pool.query(
      `SELECT t.id, t.kind, t.token, u.last_seen FROM conversation_members m
       JOIN users u ON u.id = m.user_id JOIN push_tokens t ON t.user_id = m.user_id
       WHERE m.conversation_id = $1 AND m.user_id <> $2 AND NOT m.muted`,
      [convId, sender.id],
    );
    publish(await memberIds(convId), { type: "chat", conversationId: convId });
    const targets = rows.filter((r) => !isOnline(r.last_seen));
    if (!targets.length) return;
    const title = groupTitle ?? sender.displayName;
    const text = (groupTitle ? `${sender.displayName.split(" ")[0]}: ` : "") + preview.slice(0, 140);
    const dead: string[] = [];

    const expo = targets.filter((t) => t.kind === "expo");
    if (expo.length) {
      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(expo.map((t) => ({ to: t.token, title, body: text, sound: "default", channelId: "messages", data: { conversationId: convId } }))),
      });
      const out = (await res.json().catch(() => null)) as { data?: { status: string; details?: { error?: string } }[] } | null;
      out?.data?.forEach((d, i) => {
        if (d.status === "error" && d.details?.error === "DeviceNotRegistered") dead.push(expo[i].token);
      });
    }

    if (vapid) {
      await Promise.all(
        targets
          .filter((t) => t.kind === "web")
          .map(async (t) => {
            try {
              await webpush.sendNotification(JSON.parse(t.token), JSON.stringify({ title, body: text, conversationId: convId }), { TTL: 3600 });
            } catch (e) {
              const code = (e as { statusCode?: number }).statusCode;
              if (code === 404 || code === 410) dead.push(t.token);
            }
          }),
      );
    }
    if (dead.length) await pool.query("DELETE FROM push_tokens WHERE token = ANY($1)", [dead]);
  } catch {
    /* push is best-effort */
  }
}
