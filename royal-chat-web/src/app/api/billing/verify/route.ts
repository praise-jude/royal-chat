import { fail, getUser, json } from "@/server/auth";
import { pool } from "@/server/db";
import { settleOrder } from "@/server/billing";
import { paymentsEnabled } from "@/server/paystack";

// Called when the member comes back from Paystack: confirm the payment and unlock the plan.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (!paymentsEnabled()) return fail("Online payments aren't switched on.", 503);
  const reference = new URL(req.url).searchParams.get("reference") ?? "";
  const own = (await pool.query("SELECT 1 FROM orders WHERE reference = $1 AND user_id = $2", [reference, me.id])).rowCount;
  if (!own) return fail("Order not found.", 404);
  try {
    return json({ status: await settleOrder(reference) });
  } catch {
    return fail("Couldn't confirm the payment yet. Try again in a moment.", 502);
  }
}
