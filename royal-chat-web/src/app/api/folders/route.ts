import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

const MAX_FOLDERS = 12;

// My chat folders and which conversations are in each.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT f.id, f.name, COALESCE(array_agg(i.conversation_id) FILTER (WHERE i.conversation_id IS NOT NULL), '{}') AS chats
     FROM chat_folders f LEFT JOIN chat_folder_items i ON i.folder_id = f.id
     WHERE f.user_id = $1 GROUP BY f.id ORDER BY f.created_at`,
    [me.id],
  );
  return json({ folders: rows });
}

export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const name = String((await readJson(req))?.name ?? "").trim().slice(0, 24);
  if (!name) return fail("Give the folder a name.");
  if ((await pool.query("SELECT count(*)::int AS n FROM chat_folders WHERE user_id = $1", [me.id])).rows[0].n >= MAX_FOLDERS) return fail(`You can have up to ${MAX_FOLDERS} folders.`, 409);
  const r = await pool.query("INSERT INTO chat_folders (user_id, name) VALUES ($1, $2) RETURNING id", [me.id, name]);
  return json({ id: r.rows[0].id }, 201);
}
