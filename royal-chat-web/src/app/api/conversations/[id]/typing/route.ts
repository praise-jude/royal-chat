import { fail, getUser, json } from "@/server/auth";
import { membership, memberIds } from "@/server/conv";
import { publish } from "@/server/events";
import { setTyping } from "@/server/typing";

// Clients call this while the user types (at most every ~2s). Others see "typing…" for 4 seconds.
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/typing">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);
  setTyping(id, me.id);
  publish((await memberIds(id)).filter((u) => u !== me.id), { type: "chat", conversationId: id });
  return json({ ok: true });
}
