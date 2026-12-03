// Website glue for end-to-end encryption: key storage on this device, fetching/unwrapping chat keys, enabling encryption.
import { api, type ChatMessage } from "@/lib/api";
import {
  decryptBytes,
  decryptPayload,
  encryptBytes,
  encryptPayload,
  fromB64,
  genKeyPair,
  newChatKey,
  pubOf,
  unwrapKey,
  wrapKey,
  type KeyPair,
  type Payload,
} from "@/lib/e2e-core";

export { isCipher, safetyCode } from "@/lib/e2e-core";
export type KeyState = "ready" | "missing" | "mismatch";

type Info = {
  encrypted: boolean;
  version: number;
  members: { id: string; displayName: string; publicKey: string | null; role: string }[];
  mine: { version: number; wrapped: string; nonce: string; senderPub: string }[];
};

const skName = (uid: string) => `rc_e2e_sk_${uid}`;
let me: { id: string; pair: KeyPair } | null = null;
const chatKeys = new Map<string, { at: number; keys: Map<number, Uint8Array>; info: Info }>();

/** Makes sure this device holds my private key and the server has the matching public key. */
export async function setupKeys(userId: string): Promise<KeyState> {
  const server = (await api<{ publicKey: string | null }>("/me/key")).publicKey;
  const sec = localStorage.getItem(skName(userId));
  if (sec) {
    const pair = { sec, pub: pubOf(sec) };
    if (!server) await api("/me/key", { method: "PUT", body: { publicKey: pair.pub } });
    else if (server !== pair.pub) return "mismatch";
    me = { id: userId, pair };
    return "ready";
  }
  if (server) return "missing";
  const pair = genKeyPair();
  await api("/me/key", { method: "PUT", body: { publicKey: pair.pub } });
  localStorage.setItem(skName(userId), pair.sec);
  me = { id: userId, pair };
  return "ready";
}

export const recoveryCode = (userId: string) => localStorage.getItem(skName(userId));

/** Restore my key on this device from a recovery code. */
export async function restoreKey(userId: string, code: string): Promise<KeyState> {
  const sec = code.trim();
  if (fromB64(sec).length !== 32) throw new Error("That recovery code isn't valid.");
  localStorage.setItem(skName(userId), sec);
  const st = await setupKeys(userId);
  if (st !== "ready") localStorage.removeItem(skName(userId));
  if (st === "mismatch") throw new Error("That code belongs to a different key.");
  return st;
}

/** Start over with a fresh key. Secure chats made with the old key stay locked. */
export async function resetKey(userId: string): Promise<void> {
  const pair = genKeyPair();
  await api("/me/key", { method: "PUT", body: { publicKey: pair.pub, reset: true } });
  localStorage.setItem(skName(userId), pair.sec);
  me = { id: userId, pair };
  chatKeys.clear();
}

export async function loadChat(convId: string, fresh = false) {
  const hit = chatKeys.get(convId);
  if (hit && !fresh && Date.now() - hit.at < 30_000) return hit;
  if (!me) throw new Error("Encryption isn't set up on this device.");
  const info = await api<Info>(`/conversations/${convId}/keys`);
  const keys = new Map<number, Uint8Array>();
  for (const k of info.mine) {
    const key = unwrapKey(k, me.pair.sec);
    if (key) keys.set(k.version, key);
  }
  const entry = { at: Date.now(), keys, info };
  chatKeys.set(convId, entry);
  return entry;
}

async function distribute(convId: string, version: number, key: Uint8Array, info: Info) {
  if (!me) throw new Error("Encryption isn't set up on this device.");
  const missing = info.members.filter((m) => !m.publicKey);
  if (missing.length && version === info.version + 1) throw new Error(`${missing.map((m) => m.displayName).join(", ")} must open the updated Royal Chat once before this chat can be encrypted.`);
  const keys = info.members.filter((m) => m.publicKey).map((m) => ({ userId: m.id, ...wrapKey(key, m.publicKey!, me!.pair) }));
  await api(`/conversations/${convId}/keys`, { body: { version, keys } });
  chatKeys.delete(convId);
}

export async function enableEncryption(convId: string) {
  const { info } = await loadChat(convId, true);
  await distribute(convId, info.version + 1, newChatKey(), info);
}

/** After someone is removed: new messages use a new key the removed person never had. */
export async function rotateKey(convId: string) {
  const { info } = await loadChat(convId, true);
  await distribute(convId, info.version + 1, newChatKey(), info);
}

/** After someone is added: give them the current key (people who already have it are skipped by the server). */
export async function shareCurrentKey(convId: string) {
  const { info, keys } = await loadChat(convId, true);
  const key = keys.get(info.version);
  if (key) await distribute(convId, info.version, key, info);
}

export async function sealText(convId: string, p: Payload): Promise<string> {
  const { info, keys } = await loadChat(convId);
  const key = keys.get(info.version);
  if (!key) throw new Error("This device can't open this chat's key. Restore your recovery code in Profile.");
  return encryptPayload(key, info.version, p);
}

export async function sealFile(convId: string, file: Blob): Promise<{ blob: Blob; nonce: string }> {
  const { info, keys } = await loadChat(convId);
  const key = keys.get(info.version);
  if (!key) throw new Error("This device can't open this chat's key. Restore your recovery code in Profile.");
  const { data, nonce } = encryptBytes(key, new Uint8Array(await file.arrayBuffer()));
  return { blob: new Blob([data as BlobPart], { type: "application/octet-stream" }), nonce };
}

export type Plain = { text: string; file?: Payload["a"]; locked?: boolean };

/** Opens every encrypted message of a chat; messages this device can't open come back locked. */
export async function openMessages(convId: string, messages: ChatMessage[]): Promise<Record<number, Plain>> {
  const out: Record<number, Plain> = {};
  const need = messages.some((m) => m.enc || m.replyTo?.enc);
  if (!need) return out;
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

/** Downloads and decrypts one attached file. */
export async function openFile(convId: string, attachmentId: string, file: NonNullable<Payload["a"]>): Promise<Blob> {
  const { keys, info } = await loadChat(convId);
  const res = await fetch(`/api/attachments/${attachmentId}`);
  if (!res.ok) throw new Error("File unavailable.");
  const enc = new Uint8Array(await res.arrayBuffer());
  for (const key of [keys.get(info.version), ...keys.values()]) {
    if (!key) continue;
    const plain = decryptBytes(key, enc, file.x);
    if (plain) return new Blob([plain as BlobPart], { type: file.m });
  }
  throw new Error("Can't decrypt this file.");
}
