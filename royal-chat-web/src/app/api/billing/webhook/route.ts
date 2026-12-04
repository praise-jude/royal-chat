import { json, fail } from "@/server/auth";
import { settleOrder } from "@/server/billing";
import { validSignature } from "@/server/paystack";

// Paystack calls this when a payment succeeds. The signature is checked, and the payment is confirmed again with
// Paystack before anything is given (so a forged call can't unlock anything).
export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("x-paystack-signature"))) return fail("Bad signature.", 401);
  let ev: { event?: string; data?: { reference?: string } };
  try {
    ev = JSON.parse(raw);
  } catch {
    return fail("Bad body.", 400);
  }
  if (ev.event === "charge.success" && typeof ev.data?.reference === "string") {
    try {
      await settleOrder(ev.data.reference);
    } catch {
      return fail("Try again.", 500); // Paystack retries failed webhooks
    }
  }
  return json({ ok: true });
}
