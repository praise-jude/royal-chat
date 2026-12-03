import { fail, getUser, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { memberIds, membership } from "@/server/conv";
import { publish } from "@/server/events";

// Everything a device needs to open this chat's messages: who the members' public keys are, and the chat keys wrapped for me.
export async function GET(req: Request, ctx: RouteContext<"/api/conversations/[id]/keys">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  const members = (
    await pool.query(
      `SELECT u.id, u.display_name, u.public_key, m.role FROM conversation_members m JOIN users u ON u.id = m.user_id WHERE m.conversation_id = $1`,
      [id],
    )
  ).rows;
  const mine = (await pool.query("SELECT version, wrapped, nonce, sender_pub FROM conversation_keys WHERE conversation_id = $1 AND user_id = $2 ORDER BY version", [id, me.id])).rows;
  const meta = (await pool.query("SELECT encrypted, key_version FROM conversations WHERE id = $1", [id])).rows[0];
  return json({
    encrypted: meta.encrypted,
    version: meta.key_version,
    members: members.map((m) => ({ id: m.id, displayName: m.display_name, publicKey: m.public_key, role: m.role })),
    mine: mine.map((k) => ({ version: k.version, wrapped: k.wrapped, nonce: k.nonce, senderPub: k.sender_pub })),
  });
}

type Wrapped = { userId: string; wrapped: string; nonce: string; senderPub: string };

// Turn encryption on (version 1), rotate the chat key (version + 1, after someone leaves), or hand the current key to a new member (same version).
export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/keys">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  if (mem.kind === "group" && mem.role !== "admin") return fail("Only group admins can change encryption.", 403);
  const b = await readJson(req);
  const version = Number(b?.version);
  const keys = (Array.isArray(b?.keys) ? b!.keys : []) as Wrapped[];
  if (!Number.isSafeInteger(version) || version < 1 || keys.length === 0) return fail("Missing keys.");
  for (const k of keys)
    if (typeof k?.userId !== "string" || ![k.wrapped, k.nonce, k.senderPub].every((x) => typeof x === "string" && x.length > 0 && x.length < 400)) return fail("Malformed key.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const cur = (await client.query("SELECT key_version FROM conversations WHERE id = $1 FOR UPDATE", [id])).rows[0].key_version as number;
    const ids = (await client.query("SELECT user_id FROM conversation_members WHERE conversation_id = $1", [id])).rows.map((r) => r.user_id as string);
    const given = new Set(keys.map((k) => k.userId));
    if (keys.some((k) => !ids.includes(k.userId))) throw new Error("Keys can only be given to members.");
    if (version === cur + 1) {
      if (ids.some((u) => !given.has(u))) throw new Error("Every member needs a key. Someone hasn't set up encryption yet.");
      await client.query("UPDATE conversations SET encrypted = true, key_version = $2 WHERE id = $1", [id, version]);
    } else if (version !== cur || cur === 0) {
      throw new Error("Out of date. Reload and try again.");
    }
    for (const k of keys)
      await client.query(
        "INSERT INTO conversation_keys (conversation_id, user_id, version, wrapped, nonce, sender_pub) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING",
        [id, k.userId, version, k.wrapped, k.nonce, k.senderPub],
      );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    return fail((e as Error).message, 409);
  } finally {
    client.release();
  }
  publish(await memberIds(id), { type: "chat", conversationId: id });
  return json({ ok: true });
}
