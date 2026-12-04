import { fail, getUser, json, readJson } from "@/server/auth";
import { lockedResponse } from "@/server/chatlock";
import { notifyUsers } from "@/server/notify";
import { pool } from "@/server/db";
import { isBlocked, membership, otherMembers, purgeExpired } from "@/server/conv";
import { maybeAutoReply } from "@/server/autoreply";
import { moderate } from "@/server/moderation";
import { notifyMembers } from "@/server/notify";
import { isOnline, typingUsers } from "@/server/typing";

type Reaction = { emoji: string; user: string };

function pollView(r: { poll_q: string; poll_opts: string[]; poll_multi: boolean; poll_votes: { i: number; u: string }[] }, me: string) {
  const voters = new Set(r.poll_votes.map((v) => v.u)).size;
  return {
    question: r.poll_q,
    multi: !!r.poll_multi,
    voters,
    options: r.poll_opts.map((text, i) => ({ text, votes: r.poll_votes.filter((v) => v.i === i).length, mine: r.poll_votes.some((v) => v.i === i && v.u === me) })),
  };
}

// Always returns the latest 200 messages (so reactions, deletes and read ticks stay current) plus presence / typing.
export async function GET(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);
  {
    const lk = await lockedResponse(req, id, me.id);
    if (lk) return lk;
  }

  await purgeExpired(id).catch(() => {});
  const receipts = (await pool.query("SELECT read_receipts FROM users WHERE id = $1", [me.id])).rows[0]?.read_receipts !== false;
  if (mem.kind === "direct" && receipts) {
    await pool.query(
      "UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL AND deleted_at IS NULL",
      [id, me.id],
    );
  }
  await pool.query("UPDATE messages SET delivered_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND delivered_at IS NULL", [id, me.id]);
  await pool.query(
    "UPDATE conversation_members SET last_read_id = COALESCE((SELECT max(id) FROM messages WHERE conversation_id = $1), 0) WHERE conversation_id = $1 AND user_id = $2",
    [id, me.id],
  );
  const { rows } = await pool.query(
    `SELECT m.id, m.sender_id, m.body, m.created_at, m.read_at, m.deleted_at, m.reply_to, m.edited_at, m.forwarded, m.expires_at, m.enc, m.key_version, m.auto, m.view_once, m.view_once_opened_at, m.delivered_at,
            EXISTS (SELECT 1 FROM message_stars st WHERE st.message_id = m.id AND st.user_id = $2) AS starred,
            u.display_name AS sender_name, u.verified AS sender_verified,
            a.id AS att_id, a.name AS att_name, a.mime AS att_mime, a.size AS att_size, a.duration_ms AS att_duration,
            pl.question AS poll_q, pl.options AS poll_opts, pl.multi AS poll_multi,
            COALESCE((SELECT json_agg(json_build_object('i', v.option_idx, 'u', v.user_id)) FROM poll_votes v WHERE v.message_id = m.id), '[]'::json) AS poll_votes,
            r.body AS reply_body, r.sender_id AS reply_sender, r.deleted_at AS reply_deleted, r.enc AS reply_enc,
            COALESCE((SELECT json_agg(json_build_object('emoji', x.emoji, 'user', x.user_id))
                      FROM message_reactions x WHERE x.message_id = m.id), '[]'::json) AS reactions
     FROM (SELECT * FROM messages WHERE conversation_id = $1 ORDER BY id DESC LIMIT 200) m
     JOIN users u ON u.id = m.sender_id
     LEFT JOIN attachments a ON a.id = m.attachment_id
     LEFT JOIN polls pl ON pl.message_id = m.id
     LEFT JOIN messages r ON r.id = m.reply_to
     ORDER BY m.id`,
    [id, me.id],
  );
  const pinId = (await pool.query("SELECT pinned_message_id FROM conversations WHERE id = $1", [id])).rows[0]?.pinned_message_id;
  const pinned = pinId ? ((await pool.query("SELECT id, body FROM messages WHERE id = $1 AND deleted_at IS NULL AND NOT enc", [pinId])).rows[0] ?? null) : null;
  const others = await otherMembers(id, me.id);
  const typers = typingUsers(id, others.map((o) => o.id));
  const peer =
    mem.kind === "direct" && others[0]
      ? { online: others[0].show_last_seen && isOnline(others[0].last_seen), lastSeen: others[0].show_last_seen ? others[0].last_seen : null, typing: typers.length > 0, typingNames: [] as string[] }
      : {
          online: false,
          lastSeen: null,
          typing: typers.length > 0,
          typingNames: others.filter((o) => typers.includes(o.id)).map((o) => o.display_name.split(" ")[0]),
        };
  return json({
    kind: mem.kind,
    disappearSecs: mem.disappearSecs,
    encrypted: mem.encrypted,
    keyVersion: mem.keyVersion,
    peer,
    pinned: pinned ? { id: Number(pinned.id), body: String(pinned.body).slice(0, 140) } : null,
    messages: rows.map((r) => {
      const deleted = !!r.deleted_at;
      const counts = new Map<string, { emoji: string; count: number; mine: boolean }>();
      for (const x of r.reactions as Reaction[]) {
        const c = counts.get(x.emoji) ?? { emoji: x.emoji, count: 0, mine: false };
        c.count += 1;
        c.mine = c.mine || x.user === me.id;
        counts.set(x.emoji, c);
      }
      return {
        id: Number(r.id),
        mine: r.sender_id === me.id,
        sender: r.sender_name as string,
        senderVerified: !!r.sender_verified,
        body: deleted ? "" : r.body,
        deleted,
        at: r.created_at,
        read: !!r.read_at,
        delivered: !!r.delivered_at || !!r.read_at,
        enc: !!r.enc,
        auto: !!r.auto,
        kv: r.key_version,
        edited: !!r.edited_at,
        forwarded: !!r.forwarded,
        starred: !!r.starred,
        poll: r.poll_q && !deleted ? pollView(r, me.id) : null,
        expiresAt: r.expires_at,
        viewOnce: r.view_once ? { opened: !!r.view_once_opened_at } : null,
        attachment:
          !deleted && r.att_id && (!r.view_once || (r.sender_id !== me.id && (!r.view_once_opened_at || Date.now() - new Date(r.view_once_opened_at).getTime() < 60_000))) ? { id: r.att_id, name: r.att_name, mime: r.att_mime, size: r.att_size, durationMs: r.att_duration } : null,
        replyTo: r.reply_to
          ? { id: Number(r.reply_to), mine: r.reply_sender === me.id, body: r.reply_deleted ? "" : r.reply_enc ? (r.reply_body ?? "") : (r.reply_body ?? "").slice(0, 120), enc: !!r.reply_enc, deleted: !!r.reply_deleted }
          : null,
        reactions: deleted ? [] : [...counts.values()],
      };
    }),
  });
}

// Members named with @username in a group message get their own notification.
async function notifyMentions(convId: string, me: { id: string; displayName: string }, title: string, text: string) {
  const names = [...new Set([...text.matchAll(/@([a-z0-9_.]{2,32})/gi)].map((m) => m[1].toLowerCase()))].slice(0, 10);
  if (!names.length) return;
  const { rows } = await pool.query(
    "SELECT u.id FROM conversation_members cm JOIN users u ON u.id = cm.user_id WHERE cm.conversation_id = $1 AND u.id <> $2 AND lower(u.username) = ANY($3)",
    [convId, me.id, names],
  );
  if (rows.length) await notifyUsers(rows.map((r) => r.id as string), `${me.displayName} mentioned you in ${title}`, text.slice(0, 140), convId, false).catch(() => {});
}

export async function POST(req: Request, ctx: RouteContext<"/api/conversations/[id]/messages">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const mem = await membership(id, me.id);
  if (!mem) return fail("Conversation not found.", 404);

  {
    const lk = await lockedResponse(req, id, me.id);
    if (lk) return lk;
  }
  if (mem.kind === "direct") {
    const o = (await otherMembers(id, me.id))[0];
    if (o && (await isBlocked(me.id, o.id))) return fail("You can't message this person.", 403);
  }
  const body = await readJson(req);
  // A retry of a message that already went through (e.g. sent while offline) must not create a duplicate.
  const clientId = typeof body?.clientId === "string" && body.clientId.length <= 64 ? body.clientId : null;
  if (clientId) {
    const dup = (await pool.query("SELECT id, created_at FROM messages WHERE sender_id = $1 AND client_id = $2", [me.id, clientId])).rows[0];
    if (dup) return json({ message: { id: Number(dup.id), at: dup.created_at }, duplicate: true }, 200);
  }
  const text = String(body?.body ?? "").trim();
  if (text.length > 4000) return fail("Message must be at most 4000 characters.");
  // In an encrypted chat the server only ever accepts ciphertext.
  const enc = /^e2e1:\d+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/.test(text);
  if (mem.encrypted && !enc) return fail("This chat is end-to-end encrypted. Update your app to send messages.", 400);
  if (!mem.encrypted && enc) return fail("This chat is not encrypted.", 400);
  const kv = enc ? Number(text.split(":")[1]) : null;
  if (enc && (!kv || kv > mem.keyVersion)) return fail("Unknown chat key. Reload and try again.", 409);

  // An attachment must be one I uploaded to this conversation and have not already sent.
  let attachmentId: string | null = null;
  let preview = text;
  const viewOnce = body?.viewOnce === true;
  if (body?.attachmentId != null) {
    const a = (
      await pool.query(
        `SELECT id, mime FROM attachments WHERE id::text = $1 AND conversation_id = $2 AND uploader_id = $3
         AND NOT EXISTS (SELECT 1 FROM messages WHERE attachment_id = attachments.id)`,
        [String(body.attachmentId), id, me.id],
      )
    ).rows[0];
    if (!a) return fail("That attachment is no longer available. Upload it again.", 404);
    attachmentId = a.id;
    if (viewOnce && (mem.encrypted || !a.mime.startsWith("image/"))) return fail("View once works for pictures in normal chats.", 400);
    if (!preview) preview = viewOnce ? "📷 View once photo" : a.mime.startsWith("image/") ? "📷 Photo" : a.mime.startsWith("audio/") ? "🎤 Voice message" : "📎 File";
  }
  if (!text && !attachmentId) return fail("Message can't be empty.");
  if (viewOnce && !attachmentId) return fail("Pick a picture to send once.", 400);

  // A reply must point at a message in the same conversation.
  let replyTo: number | null = null;
  if (body?.replyTo != null) {
    const rid = Number(body.replyTo);
    const ok = Number.isSafeInteger(rid) && (await pool.query("SELECT 1 FROM messages WHERE id = $1 AND conversation_id = $2", [rid, id])).rowCount;
    if (!ok) return fail("The message you're replying to no longer exists.", 404);
    replyTo = rid;
  }
  const { rows } = await pool.query(
    "INSERT INTO messages (conversation_id, sender_id, body, reply_to, attachment_id, expires_at, enc, key_version, forwarded, view_once, client_id) VALUES ($1, $2, $3, $4, $5, CASE WHEN $6::int IS NULL THEN NULL ELSE now() + make_interval(secs => $6::int) END, $7, $8, $9, $10, $11) RETURNING id, created_at",
    [id, me.id, text, replyTo, attachmentId, mem.disappearSecs, enc, kv, body?.forwarded === true, viewOnce, clientId],
  );
  if (!enc && text && mem.kind === "direct") void maybeAutoReply(id, me.id, text);
  if (!enc && text) void moderate(me.id, "message", text, { conversationId: id, ref: String(rows[0].id) });
  if (mem.kind === "group" && !enc && text.includes("@")) void notifyMentions(id, me, mem.title ?? "Group", text);
  void notifyMembers(id, me, mem.kind === "group" ? (mem.title ?? "Group") : null, enc ? "🔒 New message" : preview);
  return json({ message: { id: Number(rows[0].id), at: rows[0].created_at } }, 201);
}
