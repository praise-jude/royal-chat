import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

// Answer a request from this person: { action: "accept" | "decline" }.
export async function PUT(req: Request, ctx: RouteContext<"/api/friends/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  const action = String((await readJson(req))?.action ?? "");
  if (action === "accept") {
    const r = await pool.query("UPDATE friend_requests SET status = 'accepted' WHERE from_user = $1 AND to_user = $2 AND status = 'pending' RETURNING 1", [id, me.id]);
    return r.rowCount ? json({ status: "friends" }) : fail("That request is no longer there.", 404);
  }
  if (action === "decline") {
    await pool.query("DELETE FROM friend_requests WHERE from_user = $1 AND to_user = $2 AND status = 'pending'", [id, me.id]);
    return json({ status: "none" });
  }
  return fail("Unknown action.");
}

// Unfriend, or cancel a request I sent.
export async function DELETE(req: Request, ctx: RouteContext<"/api/friends/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail("Not found.", 404);
  await pool.query("DELETE FROM friend_requests WHERE (from_user = $1 AND to_user = $2) OR (from_user = $2 AND to_user = $1)", [me.id, id]);
  return json({ status: "none" });
}
