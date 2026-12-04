import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID, membership } from "@/server/conv";

// Put a chat in this folder ({ conversationId, add: true }) or take it out (add: false).
export async function PUT(req: Request, ctx: RouteContext<"/api/folders/[id]/chats">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const b = await readJson(req);
  const conv = String(b?.conversationId ?? "");
  if (!UUID.test(id) || !UUID.test(conv)) return fail("Folder not found.", 404);
  if (!(await pool.query("SELECT 1 FROM chat_folders WHERE id = $1 AND user_id = $2", [id, me.id])).rowCount) return fail("Folder not found.", 404);
  if (!(await membership(conv, me.id))) return fail("Conversation not found.", 404);
  if (b?.add === false) await pool.query("DELETE FROM chat_folder_items WHERE folder_id = $1 AND conversation_id = $2", [id, conv]);
  else await pool.query("INSERT INTO chat_folder_items (folder_id, conversation_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [id, conv]);
  return json({ ok: true });
}
