import { fail, getUser } from "@/server/auth";
import { pool } from "@/server/db";
import { subscribe } from "@/server/events";

export const dynamic = "force-dynamic";

// Live event stream (SSE). Clients refetch the affected data when an event arrives. While connected the user counts as online.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (s: string) => {
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          cleanup();
        }
      };
      send("retry: 2000\n\n: connected\n\n");
      const unsub = subscribe(me.id, (e) => send(`data: ${JSON.stringify(e)}\n\n`));
      const beat = setInterval(() => {
        send(": ping\n\n");
        pool.query("UPDATE users SET last_seen = now() WHERE id = $1", [me.id]).catch(() => {});
      }, 20_000);
      cleanup = () => {
        clearInterval(beat);
        unsub();
        try {
          controller.close();
        } catch {}
      };
      req.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
