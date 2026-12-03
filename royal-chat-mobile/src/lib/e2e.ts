// Phone glue for end-to-end encryption: the private key lives in the Keychain / Keystore (SecureStore) on this phone.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import nacl from "tweetnacl";
import { Platform } from "react-native";
import { api, type ChatMessage } from "@/lib/api";
import { decryptPayload, encryptPayload, fromB64, genKeyPair, newChatKey, pubOf, unwrapKey, wrapKey, type KeyPair, type Payload } from "@/lib/e2e-core";

export { safetyCode } from "@/lib/e2e-core";
export type KeyState = "ready" | "missing" | "mismatch";

// tweetnacl needs a random source; React Native has none built in.
nacl.setPRNG((x, n) => {
  const r = Crypto.getRandomBytes(n);
  for (let i = 0; i < n; i++) x[i] = r[i];
});

type Info = {
  encrypted: boolean;
  version: number;
  members: { id: string; displayName: string; publicKey: string | null; role: string }[];
  mine: { version: number; wrapped: string; nonce: string; senderPub: string }[];
};

const skName = (uid: string) => `rc_e2e_sk_${uid}`;
const store = {
  get: (k: string) => (Platform.OS === "web" ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === "web" ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === "web" ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

let me: { id: string; token: string; pair: KeyPair } | null = null;
const cache = new Map<string, { at: number; keys: Map<number, Uint8Array>; info: Info }>();

/** Makes sure this phone holds my private key and the server has the matching public key. */
export async function setupKeys(userId: string, token: string): Promise<KeyState> {
  const server = (await api<{ publicKey: string | null }>("/me/key", { token })).publicKey;
  const sec = await store.get(skName(userId));
  if (sec) {
    const pair = { sec, pub: pubOf(sec) };
    if (!server) await api("/me/key", { token, method: "PUT", body: { publicKey: pair.pub } });
    else if (server !== pair.pub) return "mismatch";
    me = { id: userId, token, pair };
    return "ready";
  }
  if (server) return "missing";
  const pair = genKeyPair();
  await api("/me/key", { token, method: "PUT", body: { publicKey: pair.pub } });
  await store.set(skName(userId), pair.sec);
  me = { id: userId, token, pair };
  return "ready";
}

export const recoveryCode = (userId: string) => store.get(skName(userId));

export async function restoreKey(userId: string, token: string, code: string): Promise<KeyState> {
  const sec = code.trim();
  let ok = false;
  try {
    ok = fromB64(sec).length === 32;
  } catch {}
  if (!ok) throw new Error("That recovery code isn't valid.");
  await store.set(skName(userId), sec);
  const st = await setupKeys(userId, token);
  if (st !== "ready") await store.del(skName(userId));
  if (st === "mismatch") throw new Error("That code belongs to a different key.");
  return st;
}

export async function resetKey(userId: string, token: string): Promise<void> {
  const pair = genKeyPair();
  await api("/me/key", { token, method: "PUT", body: { publicKey: pair.pub, reset: true } });
  await store.set(skName(userId), pair.sec);
  me = { id: userId, token, pair };
  cache.clear();
}

export async function loadChat(convId: string, fresh = false) {
  const hit = cache.get(convId);
  if (hit && !fresh && Date.now() - hit.at < 30_000) return hit;
  if (!me) throw new Error("Encryption isn't set up on this phone.");
  const info = await api<Info>(`/conversations/${convId}/keys`, { token: me.token });
  const keys = new Map<number, Uint8Array>();
  for (const k of info.mine) {
    const key = unwrapKey(k, me.pair.sec);
    if (key) keys.set(k.version, key);
  }
  const entry = { at: Date.now(), keys, info };
  cache.set(convId, entry);
  return entry;
}

async function distribute(convId: string, version: number, key: Uint8Array, info: Info) {
  if (!me) throw new Error("Encryption isn't set up on this phone.");
  const missing = info.members.filter((m) => !m.publicKey);
  if (missing.length && version === info.version + 1) throw new Error(`${missing.map((m) => m.displayName).join(", ")} must open the updated Royal Chat once before this chat can be encrypted.`);
  const keys = info.members.filter((m) => m.publicKey).map((m) => ({ userId: m.id, ...wrapKey(key, m.publicKey!, me!.pair) }));
  await api(`/conversations/${convId}/keys`, { token: me.token, body: { version, keys } });
  cache.delete(convId);
}

export async function enableEncryption(convId: string) {
  const { info } = await loadChat(convId, true);
  await distribute(convId, info.version + 1, newChatKey(), info);
}
export async function rotateKey(convId: string) {
  const { info } = await loadChat(convId, true);
  await distribute(convId, info.version + 1, newChatKey(), info);
}
export async function shareCurrentKey(convId: string) {
  const { info, keys } = await loadChat(convId, true);
  const key = keys.get(info.version);
  if (key) await distribute(convId, info.version, key, info);
}

export async function sealText(convId: string, p: Payload): Promise<string> {
  const { info, keys } = await loadChat(convId);
  const key = keys.get(info.version);
  if (!key) throw new Error("This phone can't open this chat's key. Restore your recovery code in Profile.");
  return encryptPayload(key, info.version, p);
}

export type Plain = { text: string; file?: Payload["a"]; locked?: boolean };

export async function openMessages(convId: string, messages: ChatMessage[]): Promise<Record<number, Plain>> {
  const out: Record<number, Plain> = {};
  if (!messages.some((m) => m.enc || m.replyTo?.enc)) return out;
  let keys: Map<number, Uint8Array>;
  try {
    keys = (await loadChat(convId)).keys;
  } catch {
    keys = new Map();
  }
  for (const m of messages) {
    if (!m.enc || m.deleted) continue;
    const p = decryptPayload(keys, m.body);
    out[m.id] = p ? { text: p.t, file: p.a } : { text: "", locked: true };
  }
  for (const m of messages) {
    if (m.replyTo?.enc && !m.replyTo.deleted) {
      const p = decryptPayload(keys, m.replyTo.body);
      out[-m.id] = { text: p ? p.t || "Attachment" : "", locked: !p };
    }
  }
  return out;
}
