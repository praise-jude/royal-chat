import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { iceServers } from "@/server/calls";
import { moderate, postingBlock } from "@/server/moderation";
import { MAX_GUESTS, MAX_VIEWERS, addChat, canWatch, endLive, endedInfo, getLive } from "@/server/lives";
import { notifyUsers } from "@/server/notify";
import { trackById } from "@/server/radio";
import { UUID } from "@/server/conv";

// Room state, polled about once a second: new chat lines, viewer count, and whether it ended. Polling also counts as "I'm still here".
export async function GET(req: Request, ctx: RouteContext<"/api/lives/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const l = getLive(id);
  if (!l) return json({ ended: true, outro: endedInfo(id)?.outro ?? "" });
  const host = l.host.id === me.id;
  if (!host && l.kicked.has(me.id)) return json({ ended: true, kicked: true });
  const now = Date.now();
  if (host) l.hostSeen = now;
  else {
    const v = l.viewers.get(me.id);
    if (v) v.seen = now;
  }
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  return json({
    ended: false,
    title: l.title,
    description: l.description,
    visibility: l.visibility,
    host: l.host,
    role: host ? "host" : l.mods.has(me.id) ? "mod" : "viewer",
    viewers: l.viewers.size,
    coins: l.coins,
    likes: l.likes,
    guest: l.guests[0] ?? null,
    guests: l.guests,
    music: l.music ? { ...l.music, serverTime: now } : null,
    recording: l.recording,
    settings: l.settings,
    pinned: l.pinned,
    invite: !host && (l.invites.get(me.id) ?? 0) > now - 90_000,
    raised: l.raised.has(me.id),
    viewerList: host || l.mods.has(me.id) ? [...l.viewers.entries()].map(([vid, v]) => ({ id: vid, name: v.name, raised: l.raised.has(vid), mod: l.mods.has(vid), muted: l.muted.has(vid) })).sort((a, b) => Number(b.raised) - Number(a.raised)) : undefined,
    packStickers: l.settings.pack ? (await pool.query("SELECT id, name FROM live_assets WHERE pack_id = $1 AND active AND kind = 'sticker' ORDER BY created_at", [l.settings.pack])).rows : [],
    packEmojis: l.settings.pack ? ((await pool.query("SELECT emojis FROM live_packs WHERE id = $1 AND active", [l.settings.pack])).rows[0]?.emojis ?? "").split(" ").filter(Boolean) : [],
    top: [...l.gifters.entries()].sort((a, b) => b[1].coins - a[1].coins).slice(0, 5).map(([id, g]) => ({ id, name: g.name, coins: g.coins })),
    startedAt: l.startedAt,
    chat: l.chat.filter((c) => c.n > after),
    iceServers: after === 0 ? await iceServers(true) : undefined,
  });
}

// Actions: join, leave, end (host), chat.
export async function POST(req: Request, ctx: RouteContext<"/api/lives/[id]">) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  const { id } = await ctx.params;
  const l = getLive(id);
  if (!l) return fail("This live has ended.", 404);
  const b = await readJson(req);
  const action = String(b?.action ?? "");
  const host = l.host.id === me.id;
  if (action === "join") {
    if (host) return json({ ok: true });
    if (l.kicked.has(me.id)) return fail("The host removed you from this live.", 403);
    if (!(await canWatch(l, me.id))) return fail(l.visibility === "private" ? "This is a private live. You need an invitation from the host." : "This live is for the host's followers. Follow them to watch.", 403);
    if (!l.viewers.has(me.id) && l.viewers.size >= Math.min(MAX_VIEWERS, l.settings.maxViewers)) return fail(`This live is full (${Math.min(MAX_VIEWERS, l.settings.maxViewers)} viewers). Try again in a moment.`, 409);
    if (!l.viewers.has(me.id)) addChat(l, { kind: "join", user: me.id, name: me.displayName, text: "joined" });
    if (!l.viewers.has(me.id)) l.total++;
    l.viewers.set(me.id, { name: me.displayName, seen: Date.now() });
    l.peak = Math.max(l.peak, l.viewers.size);
    return json({ ok: true });
  }
  if (action === "leave") {
    l.viewers.delete(me.id);
    l.raised.delete(me.id);
    l.guests = l.guests.filter((x) => x.id !== me.id);
    return json({ ok: true });
  }
  if (action === "kick") {
    // The host (and moderators the host appointed) can remove viewers; they can't rejoin this live.
    if (!host && !l.mods.has(me.id)) return fail("Only the host or a moderator can remove people.", 403);
    const to = String(b?.userId ?? "");
    if (!host && l.mods.has(to)) return fail("Only the host can remove a moderator.", 403);
    const who = l.viewers.get(to);
    if (!who) return json({ ok: true });
    l.mods.delete(to);
    l.muted.delete(to);
    l.viewers.delete(to);
    l.raised.delete(to);
    l.invites.delete(to);
    l.guests = l.guests.filter((x) => x.id !== to);
    l.kicked.add(to);
    addChat(l, { kind: "join", user: to, name: who.name, text: "was removed by the host" });
    return json({ ok: true });
  }
  if (action === "mod") {
    // The host appoints (or removes) a moderator from the people watching.
    if (!host) return fail("Only the host can appoint moderators.", 403);
    const to = String(b?.userId ?? "");
    if (!l.viewers.has(to)) return fail("That person isn't watching right now.", 404);
    if (b?.on === false) l.mods.delete(to);
    else if (l.mods.size >= 5 && !l.mods.has(to)) return fail("You can have up to 5 moderators.", 409);
    else l.mods.add(to);
    addChat(l, { kind: "join", user: to, name: l.viewers.get(to)!.name, text: l.mods.has(to) ? "is now a moderator" : "is no longer a moderator" });
    return json({ ok: true });
  }
  if (action === "mutechat") {
    // Stop (or allow again) one viewer from writing in the chat. The host and moderators can do this.
    if (!host && !l.mods.has(me.id)) return fail("Only the host or a moderator can mute people.", 403);
    const to = String(b?.userId ?? "");
    if (to === l.host.id || (!host && l.mods.has(to))) return fail("You can't mute that person.", 403);
    if (b?.on === false) l.muted.delete(to);
    else l.muted.add(to);
    return json({ ok: true });
  }
  if (action === "invite_watch") {
    // Invite someone to a private live (they get a notification and can then join).
    if (!host) return fail("Only the host can invite people.", 403);
    const to = String(b?.userId ?? "");
    if (!UUID.test(to) || to === me.id) return fail("Pick someone else.");
    l.invitedWatchers.add(to);
    void notifyUsers([to], `${me.displayName} invited you to a live`, l.title, "", false).catch(() => {});
    return json({ ok: true });
  }
  if (action === "report") {
    // Report a broadcast. It goes to the existing admin Reports list, linked to the broadcaster.
    if (host) return fail("You can't report your own live.");
    if (tooMany(`livereport:${me.id}`, 10)) return fail("Too many reports. Try again later.", 429);
    const reason = String(b?.reason ?? "").trim().slice(0, 30) || "Other";
    const details = `Live "${l.title}" (${l.id}). ${String(b?.details ?? "").trim().slice(0, 300)}`.trim();
    await pool.query("INSERT INTO reports (reporter_id, target_id, reason, details) VALUES ($1, $2, $3, $4)", [me.id, l.host.id, `Live: ${reason}`.slice(0, 40), details]);
    return json({ ok: true });
  }
  if (action === "recording") {
    // The host says they are recording this live. Everyone sees a REC badge and a chat notice; the file is saved on the host's own device.
    if (!host) return fail("Only the host can record.", 403);
    const on = b?.on === true;
    if (on !== l.recording) {
      l.recording = on;
      addChat(l, { kind: "join", user: me.id, name: me.displayName, text: on ? "started recording this live" : "stopped recording" });
    }
    return json({ ok: true });
  }
  if (action === "settings") {
    // Host controls for this live. Only known fields with valid values are kept.
    if (!host) return fail("Only the host can change these.", 403);
    const s = l.settings;
    const bd: Record<string, unknown> = b ?? {};
    for (const k of ["comments", "reactions", "gifts", "guestInvites"] as const) if (typeof bd[k] === "boolean") s[k] = bd[k] as boolean;
    if ([0, 5, 10, 30].includes(Number(bd.slowSec))) s.slowSec = Number(bd.slowSec);
    if (bd.maxViewers !== undefined && Number.isFinite(Number(bd.maxViewers))) s.maxViewers = Math.min(MAX_VIEWERS, Math.max(1, Math.round(Number(bd.maxViewers))));
    if (typeof bd.welcome === "string") s.welcome = bd.welcome.trim().slice(0, 140);
    if (typeof bd.outro === "string") s.outro = bd.outro.trim().slice(0, 140);
    if (typeof bd.pack === "string") {
      if (bd.pack === "") s.pack = "";
      else if (UUID.test(bd.pack) && (await pool.query("SELECT 1 FROM live_packs WHERE id = $1 AND active", [bd.pack])).rowCount) s.pack = bd.pack;
    }
    for (const t of [s.welcome, s.outro]) if (t) void moderate(me.id, "live", t, { ref: `${id}:settings` });
    return json({ ok: true, settings: s });
  }
  if (action === "pin") {
    // Pin an important message at the top of the live (or clear it).
    if (!host) return fail("Only the host can pin messages.", 403);
    l.pinned = String(b?.text ?? "").trim().slice(0, 200);
    if (l.pinned) void moderate(me.id, "live", l.pinned, { ref: `${id}:pin` });
    return json({ ok: true });
  }
  if (action === "sfx") {
    // The host plays a sound effect for the whole live (viewers can mute sound effects on their side).
    if (!host) return fail("Only the host can play sound effects.", 403);
    const sfx = String(b?.id ?? "");
    if (!/^[a-z0-9-]{2,40}$/.test(sfx)) return fail("Unknown sound.");
    if (Date.now() - l.sfxAt < 1200) return json({ ok: true, skipped: true });
    l.sfxAt = Date.now();
    addChat(l, { kind: "sfx", user: me.id, name: me.displayName, text: sfx });
    return json({ ok: true });
  }
  if (action === "music") {
    // Background music for the live: the host picks a song from the library (or null to stop). Viewers' phones and browsers play it in step.
    if (!host) return fail("Only the host can choose the music.", 403);
    if (!b?.trackId) {
      l.music = null;
      return json({ ok: true });
    }
    const t = await trackById(String(b.trackId));
    if (!t) return fail("That song isn't in the library.", 404);
    l.music = { id: t.id, title: t.title, durationMs: t.durationMs, startedAt: Date.now() };
    return json({ ok: true });
  }
  if (action === "end") {
    if (!host) return fail("Only the host can end the live.", 403);
    endLive(id, "host");
    return json({ ok: true });
  }
  // Bringing people on stage: the host invites (or a viewer raises a hand and the host invites them), the viewer accepts.
  if (action === "invite") {
    if (!host) return fail("Only the host can invite people on stage.", 403);
    const to = String(b?.userId ?? "");
    if (!l.viewers.has(to)) return fail("That person isn't watching right now.", 404);
    if (!l.settings.guestInvites) return fail("Guest invitations are turned off for this live.", 403);
    if (!l.guests.some((x) => x.id === to) && l.guests.length >= MAX_GUESTS) return fail(`The stage is full (${MAX_GUESTS} guests). Remove someone first.`, 409);
    l.invites.set(to, Date.now());
    return json({ ok: true });
  }
  if (action === "raise") {
    if (host) return json({ ok: true });
    if (b?.on === false) l.raised.delete(me.id);
    else l.raised.add(me.id);
    return json({ ok: true });
  }
  if (action === "accept") {
    if (host || (l.invites.get(me.id) ?? 0) < Date.now() - 90_000) return fail("That invitation has expired.", 410);
    if (!l.guests.some((x) => x.id === me.id) && l.guests.length >= MAX_GUESTS) return fail("The stage is full right now.", 409);
    l.invites.delete(me.id);
    l.raised.delete(me.id);
    if (!l.guests.some((x) => x.id === me.id)) l.guests.push({ id: me.id, name: me.displayName });
    addChat(l, { kind: "join", user: me.id, name: me.displayName, text: "joined the stage" });
    return json({ ok: true });
  }
  if (action === "decline") {
    l.invites.delete(me.id);
    return json({ ok: true });
  }
  if (action === "unstage") {
    // A guest can leave; the host can remove one guest (body.userId) or everyone.
    const who = host ? String(b?.userId ?? "") : me.id;
    const going = l.guests.filter((x) => !who || x.id === who);
    if (!host && !going.length) return json({ ok: true });
    for (const x of going) addChat(l, { kind: "join", user: x.id, name: x.name, text: "left the stage" });
    l.guests = l.guests.filter((x) => !going.includes(x));
    return json({ ok: true });
  }
  if (action === "like") {
    // Tap-to-like: up to 10 taps per request, and at most about 12 taps a second per person.
    const n = Math.max(1, Math.min(10, Math.floor(Number(b?.n ?? 1)) || 1));
    const last = l.likeSeen.get(me.id) ?? 0;
    const allowed = Math.min(n, Math.floor((Date.now() - last) / 80) || 0);
    if (allowed > 0) {
      l.likes += allowed;
      l.likeSeen.set(me.id, Date.now());
    }
    return json({ likes: l.likes });
  }
  if (action === "chat") {
    if (!host && !l.viewers.has(me.id)) return fail("Join the live to chat.", 403);
    if (tooMany(`livechat:${me.id}`, 200)) return fail("Slow down a little.", 429);
    const text = String(b?.text ?? "").trim().slice(0, 300);
    if (!text) return fail("Type a message.");
    if (!host && l.muted.has(me.id)) return fail("The host muted you in this live.", 403);
    if (!host) {
      // The host's rules: comments on/off, reactions on/off, slow mode.
      const emojiOnly = /^(?:\p{Extended_Pictographic}️?){1,3}$/u.test(text) || /^:s:[0-9a-f-]{36}$/.test(text);
      if (emojiOnly && !l.settings.reactions) return fail("The host turned off reactions for this live.", 403);
      if (!emojiOnly && !l.settings.comments) return fail("Comments are off for this live.", 403);
      if (!emojiOnly && l.settings.slowSec > 0) {
        const wait = (l.chatSeen.get(me.id) ?? 0) + l.settings.slowSec * 1000 - Date.now();
        if (wait > 0) return fail(`Slow mode is on. Wait ${Math.ceil(wait / 1000)}s to comment again.`, 429);
        l.chatSeen.set(me.id, Date.now());
      }
    }
    const blocked = await postingBlock(me.id);
    if (blocked) return fail(blocked, 403);
    const g = await moderate(me.id, "live", text, { ref: `${id}:${l.n + 1}` });
    // Serious abuse never reaches the live chat; milder lines are posted and the person is warned.
    if (g.hidden) return json({ ok: true, hidden: true, warning: g.warning });
    addChat(l, { kind: "chat", user: me.id, name: me.displayName, text });
    return json({ ok: true, warning: g.warning });
  }
  return fail("Unknown action.");
}
