import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { membership } from "@/server/conv";
import { premiumOf } from "@/server/settings";

// My own per-chat settings: pin to top (max 3), mute notifications, archive.
export async function PATCH(req: Request, ctx: RouteContext<"/api/conversations/[id]/prefs">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  if (!(await membership(id, me.id))) return fail("Conversation not found.", 404);
  const b = await readJson(req);
  if (!b) return fail("Send JSON.");
  if (typeof b.pinned === "boolean") {
    if (b.pinned) {
      const n = (await pool.query("SELECT count(*)::int AS n FROM conversation_members WHERE user_id = $1 AND pinned_at IS NOT NULL AND conversation_id <> $2", [me.id, id])).rows[0].n;
      const limit = (await premiumOf(me.id)) ? 10 : 3;
      if (n >= limit) return fail(limit === 3 ? "You can pin up to 3 chats. Royal Premium raises this to 10." : "You can pin up to 10 chats.");
    }
    await pool.query("UPDATE conversation_members SET pinned_at = CASE WHEN $3 THEN now() ELSE NULL END WHERE conversation_id = $1 AND user_id = $2", [id, me.id, b.pinned]);
  }
  if (typeof b.locked === "boolean") {
    if (b.locked && !(await pool.query("SELECT 1 FROM users WHERE id = $1 AND chat_pin_hash IS NOT NULL", [me.id])).rowCount) return fail("Set a chat PIN first (Settings → Chat lock).", 400);
    await pool.query("UPDATE conversation_members SET locked = $3 WHERE conversation_id = $1 AND user_id = $2", [id, me.id, b.locked]);
  }
  if (typeof b.draft === "string") {
    const mem = await membership(id, me.id);
    // Drafts are stored readable on the server, so secure (encrypted) chats keep theirs on the device only.
    if (!mem?.encrypted) await pool.query("UPDATE conversation_members SET draft = $3 WHERE conversation_id = $1 AND user_id = $2", [id, me.id, b.draft.slice(0, 4000) || null]);
  }
  if (typeof b.muted === "boolean") await pool.query("UPDATE conversation_members SET muted = $3 WHERE conversation_id = $1 AND user_id = $2", [id, me.id, b.muted]);
  if (typeof b.archived === "boolean")
    await pool.query("UPDATE conversation_members SET archived = $3, pinned_at = CASE WHEN $3 THEN NULL ELSE pinned_at END WHERE conversation_id = $1 AND user_id = $2", [id, me.id, b.archived]);
  return json({ ok: true });
}
