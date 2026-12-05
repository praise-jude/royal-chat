import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { isBlocked, membership, memberIds, UUID } from "@/server/conv";
import { publish } from "@/server/events";
import { giftById, spendOnGift } from "@/server/gifts";
import { addChat, getLive } from "@/server/lives";
import { notifyUsers } from "@/server/notify";

// Send a gift (spends coins). Context: a chat (conversationId), a live room (liveId) or just a profile.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`gift:${me.id}`, 120)) return fail("Slow down a little, then try again.", 429);
  const b = await readJson(req);
  const to = String(b?.toUserId ?? "");
  const gift = giftById(String(b?.gift ?? ""));
  const qty = Math.min(99, Math.max(1, Math.floor(Number(b?.qty ?? 1)) || 1));
  if (!UUID.test(to) || !gift) return fail("Pick a gift and a person.");
  if (to === me.id) return fail("You can't send a gift to yourself.");
  const target = (await pool.query("SELECT display_name FROM users WHERE id = $1", [to])).rows[0];
  if (!target) return fail("No such user.", 404);
  if (await isBlocked(me.id, to)) return fail("You can't send a gift to this person.", 403);

  let context = "profile";
  let convId: string | null = null;
  let live = null;
  if (b?.conversationId) {
    convId = String(b.conversationId);
    const mem = await membership(convId, me.id);
    const theirs = mem ? (await memberIds(convId)).includes(to) : false;
    if (!mem || !theirs) return fail("That person isn't in this chat.", 403);
    context = "chat";
  } else if (b?.liveId) {
    live = getLive(String(b.liveId));
    if (!live || live.host.id !== to) return fail("That live has ended.", 404);
    if (!live.settings.gifts) return fail("The host turned off gifts for this live.", 403);
    context = "live";
  }

  const left = await spendOnGift(me.id, to, gift, qty, context);
  if (left === null) return fail("Not enough coins. Claim your daily coins in your profile.", 402);

  const label = `${gift.emoji} ${me.displayName} sent ${qty > 1 ? `${qty} × ` : "a "}${gift.name}`;
  if (convId) {
    await pool.query("INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3)", [convId, me.id, label]);
    publish(await memberIds(convId), { type: "chat", conversationId: convId });
  } else if (live) {
    live.coins += gift.cost * qty;
    const gf = live.gifters.get(me.id) ?? { name: me.displayName, coins: 0 };
    gf.coins += gift.cost * qty;
    live.gifters.set(me.id, gf);
    addChat(live, { kind: "gift", user: me.id, name: me.displayName, text: gift.name, emoji: gift.emoji, qty });
  } else {
    void notifyUsers([to], "You got a gift", label, "", false).catch(() => {});
  }
  return json({ coins: left, label });
}
