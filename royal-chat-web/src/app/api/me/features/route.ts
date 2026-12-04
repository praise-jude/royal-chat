import { fail, getUser, json } from "@/server/auth";
import { gateStates } from "@/server/gates";

// My follower count and which features are open for me.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  return json(await gateStates(me.id));
}
