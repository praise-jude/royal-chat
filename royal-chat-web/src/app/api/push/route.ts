import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

// Public key the browser needs to subscribe to Web Push.
export async function GET() {
  return json({ publicKey: process.env.VAPID_PUBLIC ?? null });
}

// Register this device. Body: { kind: "expo", token } or { kind: "web", subscription }.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const body = await readJson(req);
  let token: string;
  let kind: "expo" | "web" | "fcm";
  if (body?.kind === "expo" && typeof body.token === "string" && /^Expo(nent)?PushToken\[[^\]]{8,100}\]$/.test(body.token)) {
    kind = "expo";
    token = body.token;
  } else if (body?.kind === "fcm" && typeof body.token === "string" && /^[A-Za-z0-9_:\-]{50,400}$/.test(body.token)) {
    kind = "fcm";
    token = body.token;
  } else if (body?.kind === "web" && body.subscription && typeof (body.subscription as { endpoint?: unknown }).endpoint === "string") {
    const s = body.subscription as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
    if (!s.endpoint.startsWith("https://") || !s.keys?.p256dh || !s.keys?.auth) return fail("Invalid subscription.");
    kind = "web";
    token = JSON.stringify({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } });
  } else return fail("Invalid push registration.");
  await pool.query(
    `INSERT INTO push_tokens (user_id, kind, token) VALUES ($1, $2, $3)
     ON CONFLICT (token) DO UPDATE SET user_id = $1, created_at = now()`,
    [me.id, kind, token],
  );
  return json({ ok: true }, 201);
}

// Unregister (e.g. on sign-out). Body: { token } — the Expo token or the web endpoint URL.
export async function DELETE(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const t = String((await readJson(req))?.token ?? "");
  await pool.query("DELETE FROM push_tokens WHERE user_id = $1 AND (token = $2 OR token LIKE $3)", [me.id, t, `%"endpoint":${JSON.stringify(t)}%`]);
  return json({ ok: true });
}
