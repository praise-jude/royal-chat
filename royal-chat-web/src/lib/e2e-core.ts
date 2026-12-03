// End-to-end encryption primitives, shared by the website and the phone app (identical file in both).
// Curve25519 key pairs (nacl.box) wrap a random 32-byte chat key for each member; messages and files are
// encrypted with that chat key (nacl.secretbox: XSalsa20-Poly1305). The server only ever sees ciphertext.
import nacl from "tweetnacl";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const LOOKUP: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET[i]] = i;

export function toB64(b: Uint8Array): string {
  let out = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63] + (i + 1 < b.length ? ALPHABET[(n >> 6) & 63] : "=") + (i + 2 < b.length ? ALPHABET[n & 63] : "=");
  }
  return out;
}

export function fromB64(s: string): Uint8Array {
  const clean = s.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buf = 0;
  let bits = 0;
  let j = 0;
  for (const ch of clean) {
    const v = LOOKUP[ch];
    if (v === undefined) throw new Error("bad base64");
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[j++] = (buf >> bits) & 255;
    }
  }
  return out;
}

export function utf8Encode(s: string): Uint8Array {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

export function utf8Decode(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; ) {
    const c = b[i++];
    let cp: number;
    if (c < 0x80) cp = c;
    else if (c < 0xe0) cp = ((c & 31) << 6) | (b[i++] & 63);
    else if (c < 0xf0) {
      cp = ((c & 15) << 12) | ((b[i] & 63) << 6) | (b[i + 1] & 63);
      i += 2;
    } else {
      cp = ((c & 7) << 18) | ((b[i] & 63) << 12) | ((b[i + 1] & 63) << 6) | (b[i + 2] & 63);
      i += 3;
    }
    s += String.fromCodePoint(cp);
  }
  return s;
}

export type KeyPair = { pub: string; sec: string };
export type Wrapped = { wrapped: string; nonce: string; senderPub: string };
export type FilePart = { n: string; m: string; s: number; d?: number | null; x: string };
export type Payload = { t: string; a?: FilePart };

export function genKeyPair(): KeyPair {
  const k = nacl.box.keyPair();
  return { pub: toB64(k.publicKey), sec: toB64(k.secretKey) };
}
export const pubOf = (sec: string) => toB64(nacl.box.keyPair.fromSecretKey(fromB64(sec)).publicKey);
export const newChatKey = () => nacl.randomBytes(32);

export function wrapKey(chatKey: Uint8Array, recipientPub: string, me: KeyPair): Wrapped {
  const nonce = nacl.randomBytes(24);
  const boxed = nacl.box(chatKey, nonce, fromB64(recipientPub), fromB64(me.sec));
  return { wrapped: toB64(boxed), nonce: toB64(nonce), senderPub: me.pub };
}

export function unwrapKey(w: Wrapped, mySec: string): Uint8Array | null {
  try {
    return nacl.box.open(fromB64(w.wrapped), fromB64(w.nonce), fromB64(w.senderPub), fromB64(mySec));
  } catch {
    return null;
  }
}

const PREFIX = "e2e1:";
export const isCipher = (body: string) => body.startsWith(PREFIX);

export function encryptPayload(key: Uint8Array, version: number, p: Payload): string {
  const nonce = nacl.randomBytes(24);
  return `${PREFIX}${version}:${toB64(nonce)}:${toB64(nacl.secretbox(utf8Encode(JSON.stringify(p)), nonce, key))}`;
}

export function decryptPayload(keys: Map<number, Uint8Array>, body: string): Payload | null {
  try {
    const [, v, n, c] = body.split(":");
    const key = keys.get(Number(v));
    if (!key) return null;
    const plain = nacl.secretbox.open(fromB64(c), fromB64(n), key);
    return plain ? (JSON.parse(utf8Decode(plain)) as Payload) : null;
  } catch {
    return null;
  }
}

export function encryptBytes(key: Uint8Array, data: Uint8Array): { data: Uint8Array; nonce: string } {
  const nonce = nacl.randomBytes(24);
  return { data: nacl.secretbox(data, nonce, key), nonce: toB64(nonce) };
}
export function decryptBytes(key: Uint8Array, data: Uint8Array, nonce: string): Uint8Array | null {
  return nacl.secretbox.open(data, fromB64(nonce), key);
}

/** A short code two people can compare in person (or over a call) to confirm nobody swapped their keys. */
export function safetyCode(pubA: string, pubB: string): string {
  const [x, y] = [pubA, pubB].sort();
  const h = nacl.hash(utf8Encode(x + y));
  let out = "";
  for (let i = 0; i < 12; i++) out += String(((h[i * 2] << 8) | h[i * 2 + 1]) % 100000).padStart(5, "0") + (i % 4 === 3 ? "\n" : " ");
  return out.trim();
}
