import { api } from "./api";

type State = "on" | "off" | "denied" | "unsupported";

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function pushState(): Promise<State> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = await reg?.pushManager.getSubscription();
  if (sub && Notification.permission === "granted") {
    // Make sure the server still knows this browser (e.g. after signing in as someone else).
    api("/push", { body: { kind: "web", subscription: sub.toJSON() } }).catch(() => {});
    return "on";
  }
  return "off";
}

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Asks permission, subscribes this browser to Web Push and registers the subscription with the server. */
export async function enablePush(): Promise<State> {
  if (!supported()) return "unsupported";
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  const { publicKey } = await api<{ publicKey: string | null }>("/push");
  if (!publicKey) return "unsupported";
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  await api("/push", { body: { kind: "web", subscription: sub.toJSON() } });
  return "on";
}
