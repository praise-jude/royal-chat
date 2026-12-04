import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

const MAX_LISTS = 20;
const MAX_RECIPIENTS = 100;

// My broadcast lists, each with its members.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT l.id, l.name,
            COALESCE(json_agg(json_build_object('id', u.id, 'username', u.username, 'displayName', u.display_name, 'avatarV', u.avatar_v) ORDER BY u.display_name) FILTER (WHERE u.id IS NOT NULL), '[]') AS members
     FROM broadcast_lists l
     LEFT JOIN broadcast_members m ON m.list_id = l.id
     LEFT JOIN users u ON u.id = m.user_id
     WHERE l.owner_id = $1 GROUP BY l.id ORDER BY l.created_at DESC`,
    [me.id],
  );
  return json({ lists: rows });
}

// Create a list: { name, members: [userId, ...] }.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const b = await readJson(req);
  const name = String(b?.name ?? "").trim().slice(0, 40);
  if (!name) return fail("Give the list a name.");
  const ids: string[] = [...new Set<string>((Array.isArray(b?.members) ? b.members : []).map(String))].filter((x) => x !== me.id);
  if (ids.length < 1) return fail("Add at least one person.");
  if (ids.length > MAX_RECIPIENTS) return fail(`A list can have up to ${MAX_RECIPIENTS} people.`);
  if ((await pool.query("SELECT count(*)::int AS n FROM broadcast_lists WHERE owner_id = $1", [me.id])).rows[0].n >= MAX_LISTS) return fail(`You can have up to ${MAX_LISTS} lists.`, 409);
  const valid = (await pool.query("SELECT id FROM users WHERE id::text = ANY($1) AND NOT suspended", [ids])).rows.map((r) => r.id as string);
  const l = (await pool.query("INSERT INTO broadcast_lists (owner_id, name) VALUES ($1, $2) RETURNING id", [me.id, name])).rows[0];
  await pool.query("INSERT INTO broadcast_members (list_id, user_id) SELECT $1, unnest($2::uuid[])", [l.id, valid]);
  return json({ id: l.id }, 201);
}
