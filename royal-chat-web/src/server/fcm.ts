import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";

// Sends phone notifications straight to Google's free Firebase Cloud Messaging (HTTP v1) from our own server.
// The service-account key stays on the server (never in the repository). Without the file, FCM is simply off.
const KEY_FILE = process.env.FCM_SERVICE_ACCOUNT_FILE ?? "/etc/royal-chat/fcm-service-account.json";

type Account = { project_id: string; client_email: string; private_key: string };
let account: Account | null | undefined;
function load(): Account | null {
  if (account !== undefined) return account;
  try {
    const a = JSON.parse(readFileSync(KEY_FILE, "utf8")) as Account;
    account = a.project_id && a.client_email && a.private_key ? a : null;
  } catch {
    account = null;
  }
  return account;
}
export const fcmEnabled = () => !!load();

let cached: { token: string; exp: number } | null = null;
const b64 = (x: Buffer | string) => Buffer.from(x).toString("base64url");

async function accessToken(a: Account): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64(JSON.stringify({ iss: a.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(a.private_key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64(sig)}` }),
  });
  const d = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!res.ok || !d?.access_token) throw new Error("FCM auth failed");
  cached = { token: d.access_token, exp: Date.now() + (d.expires_in ?? 3600) * 1000 };
  return cached.token;
}

export type FcmResult = "ok" | "dead" | "error";

/** Send one notification to one device. "dead" means the token is no longer valid and should be removed. */
export async function sendFcm(deviceToken: string, title: string, body: string, data: Record<string, string>, opts: { call?: boolean } = {}): Promise<FcmResult> {
  const a = load();
  if (!a) return "error";
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${await accessToken(a)}`, "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          token: deviceToken,
          notification: { title, body },
          data,
          android: {
            priority: "HIGH",
            ttl: opts.call ? "30s" : "3600s",
            // A call must wake the screen and buzz like a ring: top priority, visible on the lock screen, long vibration, replaced (not stacked) on every repeat.
            notification: opts.call
              ? { channel_id: "messages", sound: "default", notification_priority: "PRIORITY_MAX", visibility: "PUBLIC", default_vibrate_timings: false, vibrate_timings: ["0s", "0.7s", "0.4s", "0.7s"], tag: "incoming-call", default_light_settings: true }
              : { channel_id: "messages", sound: "default" },
          },
        },
      }),
    });
    if (res.ok) return "ok";
    const d = (await res.json().catch(() => null)) as { error?: { status?: string } } | null;
    return res.status === 404 || d?.error?.status === "UNREGISTERED" ? "dead" : "error";
  } catch {
    return "error";
  }
}
