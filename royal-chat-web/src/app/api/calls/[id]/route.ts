import { fail, getUser, json, readJson } from "@/server/auth";
import { endCall, getCall } from "@/server/calls";
import { pool } from "@/server/db";
import { publish } from "@/server/events";

// Body: { action: "accept" | "decline" | "end" }
export async function POST(req: Request, ctx: RouteContext<"/api/calls/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const c = getCall(id, me.id);
  if (!c) return fail("Call not found.", 404);
  const action = (await readJson(req))?.action;

  if (action === "accept") {
    if (c.callee.id !== me.id || c.state !== "ringing") return fail("This call can't be answered.", 409);
    c.state = "active";
    c.answeredAt = Date.now();
  } else if (action === "decline") {
    if (c.callee.id !== me.id) return fail("Only the person being called can decline.", 403);
    endCall(c, "declined");
  } else if (action === "end") {
    endCall(c, c.state === "ringing" && c.caller.id === me.id ? "missed" : "ended");
  } else return fail("Unknown action.");

  // Leave a call record in the chat once, when it ends (plaintext on purpose: it carries no message content).
  if (c.state === "ended" && !c.summarized) {
    c.summarized = true;
    const kind = c.video ? "video" : "voice";
    const secs = c.answeredAt ? Math.round((Date.now() - c.answeredAt) / 1000) : 0;
    const text = c.answeredAt
      ? `📞 ${kind[0].toUpperCase() + kind.slice(1)} call · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`
      : c.reason === "declined"
        ? `📞 Declined ${kind} call`
        : `📞 Missed ${kind} call`;
    await pool.query("INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3)", [c.convId, c.caller.id, text]);
    // Keep it for the Calls page (call history).
    await pool
      .query("INSERT INTO video_calls (id, caller_id, callee_id, conversation_id, video, duration_secs, outcome) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING", [c.id, c.caller.id, c.callee.id, c.convId, c.video, secs, c.answeredAt ? "answered" : c.reason === "declined" ? "declined" : "missed"])
      .catch(() => {});
  }
  publish([c.caller.id, c.callee.id], { type: "call" });
  return json({ ok: true, state: c.state });
}
