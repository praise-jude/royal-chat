import { createHmac, timingSafeEqual } from "node:crypto";

// Paystack (a licensed Nigerian payment provider). All card handling happens on Paystack's pages; we only start
// a payment and later confirm it with Paystack before giving anything. The secret key lives only on the server.
const SECRET = () => process.env.PAYSTACK_SECRET_KEY ?? "";
export const paymentsEnabled = () => SECRET().startsWith("sk_");

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`https://api.paystack.co${path}`, { ...init, headers: { authorization: `Bearer ${SECRET()}`, "content-type": "application/json", ...(init?.headers ?? {}) } });
  const d = (await res.json().catch(() => null)) as T & { status?: boolean; message?: string };
  if (!res.ok || !d?.status) throw new Error(d?.message ?? "Payment provider error.");
  return d;
}

export async function initTransaction(p: { reference: string; email: string; amountKobo: number; callbackUrl: string; metadata: Record<string, unknown> }) {
  const d = await call<{ data: { authorization_url: string } }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({ reference: p.reference, email: p.email, amount: p.amountKobo, currency: "NGN", callback_url: p.callbackUrl, metadata: p.metadata }),
  });
  return d.data.authorization_url;
}

export async function verifyTransaction(reference: string) {
  const d = await call<{ data: { status: string; amount: number; currency: string; reference: string } }>(`/transaction/verify/${encodeURIComponent(reference)}`);
  return d.data;
}

/** Paystack signs the raw webhook body with HMAC-SHA512 using the secret key. */
export function validSignature(raw: string, signature: string | null): boolean {
  if (!SECRET() || !signature) return false;
  const a = Buffer.from(createHmac("sha512", SECRET()).update(raw).digest("hex"));
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
