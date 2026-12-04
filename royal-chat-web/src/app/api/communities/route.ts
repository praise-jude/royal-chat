import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

// All communities (discoverable), with member counts, whether I have joined, and the latest post.
export async function GET(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.description,
            (SELECT count(*) FROM community_members m WHERE m.community_id = c.id)::int AS members,
            EXISTS (SELECT 1 FROM community_members m WHERE m.community_id = c.id AND m.user_id = $1) AS joined,
            lp.body AS last_body, lp.created_at AS last_at
     FROM communities c
     LEFT JOIN LATERAL (
       SELECT body, created_at FROM community_posts WHERE community_id = c.id AND NOT hidden ORDER BY id DESC LIMIT 1
     ) lp ON true
     ORDER BY joined DESC, COALESCE(lp.created_at, c.created_at) DESC
     LIMIT 100`,
    [me.id],
  );
  return json({
    communities: rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      members: r.members,
      joined: r.joined,
      last: r.last_body ? { body: r.last_body, at: r.last_at } : null,
    })),
  });
}

export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const body = await readJson(req);
  const name = String(body?.name ?? "").trim();
  const description = String(body?.description ?? "").trim();
  if (name.length < 3 || name.length > 60) return fail("Name must be 3-60 characters.");
  if (description.length > 300) return fail("Description is at most 300 characters.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "INSERT INTO communities (name, description, owner_id) VALUES ($1, $2, $3) RETURNING id",
      [name, description, me.id],
    );
    await client.query("INSERT INTO community_members (community_id, user_id) VALUES ($1, $2)", [rows[0].id, me.id]);
    await client.query("COMMIT");
    return json({ id: rows[0].id }, 201);
  } catch (e) {
    await client.query("ROLLBACK");
    if ((e as { code?: string }).code === "23505") return fail("A community with that name already exists.", 409);
    throw e;
  } finally {
    client.release();
  }
}
