"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { CATS, SFX, isAssetId, playAssetSound, playSfx, savedSpeaker, sfxCat, testBeep, type SfxPrefs } from "@/lib/sfx";

export type LivePrefs = { liveSfx: boolean; liveMusic: boolean; liveEmojiAnim: boolean; liveGiftAnim: boolean; liveReduceMotion: boolean; liveHideChat: boolean; liveSaver: boolean };
export type HostSettings = { pack?: string; comments: boolean; reactions: boolean; gifts: boolean; guestInvites: boolean; slowSec: number; maxViewers: number; welcome: string; outro: string };

function Switch({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 10, alignItems: "center", padding: "6px 0" }}>
      <span style={{ width: 40, height: 22, borderRadius: 11, background: on ? "#6f6cff" : "rgba(255,255,255,.2)", position: "relative", flex: "none", transition: "background .2s" }}>
        <span style={{ position: "absolute", top: 2, left: on ? 20 : 2, width: 18, height: 18, borderRadius: 9, background: "#fff", transition: "left .2s" }} />
      </span>
      <span style={{ flex: 1 }}>
        {label}
        {sub && <small className="text-muted" style={{ display: "block" }}>{sub}</small>}
      </span>
    </button>
  );
}

/** One place for everything about how a live looks, sounds and behaves: my viewing preferences, sound volumes, and (for the host) the rules for this live. */
export default function LiveSettingsPanel(p: {
  host: boolean;
  liveId: string;
  hostId: string;
  settings: HostSettings | undefined;
  pinned: string;
  prefs: LivePrefs;
  onPrefs: (patch: Partial<LivePrefs>) => void;
  sfx: SfxPrefs;
  onSfx: (s: SfxPrefs) => void;
  onToast: (m: string) => void;
  onSpeaker: (id: string) => void;
  onClose: () => void;
}) {
  const s = p.settings;
  const [welcome, setWelcome] = useState(s?.welcome ?? "");
  const [outro, setOutro] = useState(s?.outro ?? "");
  const [pin, setPin] = useState(p.pinned);
  const [tab, setTab] = useState<"watch" | "host" | "sounds" | "board">(p.host ? "host" : "watch");
  const [assets, setAssets] = useState<{ sounds: { id: string; slug: string | null; name: string; category: string }[]; packs: { id: string; name: string; emojis: string[] }[] }>({ sounds: [], packs: [] });
  const [period, setPeriod] = useState<"day" | "week">("day");
  const [board, setBoard] = useState<{ id: string; name: string; coins: number }[] | null>(null);
  useEffect(() => {
    api<typeof assets>("/live-assets").then(setAssets).catch(() => {});
  }, []);
  const [speakers, setSpeakers] = useState<{ id: string; label: string }[]>([]);
  const [speaker, setSpeaker] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      setSpeaker(savedSpeaker());
      navigator.mediaDevices
        ?.enumerateDevices()
        .then((all) => setSpeakers(all.filter((d) => d.kind === "audiooutput").map((d) => ({ id: d.deviceId, label: d.label }))))
        .catch(() => {});
    }, 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (tab !== "board") return;
    let live = true;
    api<{ top: { id: string; name: string; coins: number }[] }>(`/gifts/board?to=${p.hostId}&period=${period}`)
      .then((r) => live && setBoard(r.top))
      .catch(() => live && setBoard([]));
    return () => {
      live = false;
    };
  }, [tab, period, p.hostId]);
  const save = (body: Record<string, unknown>, done = "Saved ✓") => api(`/lives/${p.liveId}`, { body: { action: "settings", ...body } }).then(() => p.onToast(done)).catch((e) => p.onToast((e as Error).message));
  const vol = (k: keyof SfxPrefs) => (
    <input type="range" min={0} max={1} step={0.05} value={p.sfx[k]} aria-label={`${k} volume`} onChange={(e) => p.onSfx({ ...p.sfx, [k]: Number(e.target.value) })} style={{ flex: 1 }} />
  );
  const preview = (id: string, cat?: keyof SfxPrefs) => {
    const v = p.sfx.master * p.sfx[cat ?? sfxCat(id)];
    if (!(isAssetId(id) ? playAssetSound(id, v) : playSfx(id, v))) p.onToast("Tap anywhere on the page first, then try again. Your browser blocks sound until you do.");
  };
  const broadcast = (id: string, cat?: keyof SfxPrefs) => {
    preview(id, cat);
    void api(`/lives/${p.liveId}`, { body: { action: "sfx", id } }).catch((e) => p.onToast((e as Error).message));
  };
  return (
    <div role="dialog" aria-label="Live settings" style={{ position: "absolute", right: 12, bottom: 64, width: "min(380px, calc(100% - 24px))", maxHeight: "72%", overflowY: "auto", padding: 14, borderRadius: 18, background: "rgba(10,10,40,.97)", border: "1px solid rgba(255,255,255,.14)", display: "grid", gap: 8, zIndex: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <strong style={{ flex: 1 }}>⚙ Live settings</strong>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close settings" onClick={p.onClose}>
          <X size={18} />
        </button>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {(p.host ? (["host", "watch", "sounds", "board"] as const) : (["watch", "sounds", "board"] as const)).map((t) => (
          <button key={t} type="button" className="btn btn-secondary" aria-pressed={tab === t} style={tab === t ? { background: "rgba(111,140,255,.35)" } : undefined} onClick={() => setTab(t)}>
            {t === "host" ? "Host controls" : t === "watch" ? "My viewing" : t === "sounds" ? "Sounds" : "Supporters"}
          </button>
        ))}
      </div>

      {tab === "host" && p.host && s && (
        <>
          <Switch label="Comments" sub="Off: only you can write in the chat." on={s.comments} onChange={(v) => void save({ comments: v })} />
          <Switch label="Emoji reactions" on={s.reactions} onChange={(v) => void save({ reactions: v })} />
          <Switch label="Gifts" on={s.gifts} onChange={(v) => void save({ gifts: v })} />
          <Switch label="Guest invitations" sub="Off: nobody can be invited onto the stage." on={s.guestInvites} onChange={(v) => void save({ guestInvites: v })} />
          <div>
            <small className="text-muted">Slow mode (time between comments from each viewer)</small>
            <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
              {[0, 5, 10, 30].map((n) => (
                <button key={n} type="button" className="btn btn-secondary" aria-pressed={s.slowSec === n} style={s.slowSec === n ? { background: "rgba(111,140,255,.35)" } : undefined} onClick={() => void save({ slowSec: n })}>
                  {n === 0 ? "Off" : `${n}s`}
                </button>
              ))}
            </div>
          </div>
          {assets.packs.length > 0 && (
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ flex: 1 }}>Reaction pack</span>
              <select className="input" style={{ width: 170 }} value={s.pack ?? ""} onChange={(e) => void save({ pack: e.target.value })}>
                <option value="">Standard reactions</option>
                {assets.packs.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name} {k.emojis.slice(0, 4).join("")}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ flex: 1 }}>Most people who can watch</span>
            <select className="input" style={{ width: 80 }} value={s.maxViewers} onChange={(e) => void save({ maxViewers: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            Welcome message (viewers see it when they join)
            <input className="input" maxLength={140} value={welcome} onChange={(e) => setWelcome(e.target.value)} placeholder="Welcome to my live! 👑" />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            Goodbye message (shown when the live ends)
            <input className="input" maxLength={140} value={outro} onChange={(e) => setOutro(e.target.value)} placeholder="Thank you for watching! 💜" />
          </label>
          <button type="button" className="btn btn-secondary" onClick={() => void save({ welcome, outro })}>
            Save messages
          </button>
          <label style={{ display: "grid", gap: 4 }}>
            Pinned message (stays at the top of the chat)
            <input className="input" maxLength={200} value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Follow me and share this live!" />
          </label>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={() => void api(`/lives/${p.liveId}`, { body: { action: "pin", text: pin } }).then(() => p.onToast("Pinned ✓")).catch((e) => p.onToast((e as Error).message))}>
              Pin it
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void api(`/lives/${p.liveId}`, { body: { action: "pin", text: "" } }).then(() => (setPin(""), p.onToast("Unpinned")))}>
              Clear
            </button>
          </div>
          <small className="text-muted">Moderation: use Kick out in the Watching list. Abusive words are filtered by the Safety Centre automatically.</small>
        </>
      )}

      {tab === "watch" && (
        <>
          <Switch label="Sound effects" on={p.prefs.liveSfx} onChange={(v) => p.onPrefs({ liveSfx: v })} />
          <Switch label="Background music from the host" sub="When the host shares a song with a phone live." on={p.prefs.liveMusic} onChange={(v) => p.onPrefs({ liveMusic: v })} />
          <Switch label="Floating emoji reactions" on={p.prefs.liveEmojiAnim} onChange={(v) => p.onPrefs({ liveEmojiAnim: v })} />
          <Switch label="Gift animations" on={p.prefs.liveGiftAnim} onChange={(v) => p.onPrefs({ liveGiftAnim: v })} />
          <Switch label="Reduce motion" sub="Fewer, simpler animations." on={p.prefs.liveReduceMotion} onChange={(v) => p.onPrefs({ liveReduceMotion: v })} />
          <Switch label="Hide live comments" on={p.prefs.liveHideChat} onChange={(v) => p.onPrefs({ liveHideChat: v })} />
          <Switch label="Data saver" sub="Skips extra pictures and animations to use less data." on={p.prefs.liveSaver} onChange={(v) => p.onPrefs({ liveSaver: v })} />
          <small className="text-muted">These settings are saved on your account and follow you to every device.</small>
        </>
      )}

      {tab === "board" && (
        <>
          <div style={{ display: "flex", gap: 6 }}>
            {(["day", "week"] as const).map((k) => (
              <button key={k} type="button" className="btn btn-secondary" aria-pressed={period === k} style={period === k ? { background: "rgba(111,140,255,.35)" } : undefined} onClick={() => setPeriod(k)}>
                {k === "day" ? "Today" : "This week"}
              </button>
            ))}
          </div>
          {board === null && <small className="text-muted">Loading…</small>}
          {board?.length === 0 && <small className="text-muted">No gifts yet {period === "day" ? "today" : "this week"}. Be the first supporter! 💎</small>}
          {board?.map((r, i) => (
            <div key={r.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ width: 28 }}>{["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`}</span>
              <span style={{ flex: 1 }}>{r.name}</span>
              <b>💎 {r.coins}</b>
            </div>
          ))}
        </>
      )}

      {tab === "sounds" && (
        <>
          <div style={{ display: "grid", gap: 6, padding: 8, borderRadius: 12, background: "rgba(255,255,255,.06)" }}>
            <b>🔊 Sound check</b>
            <small className="text-muted">Cannot hear anyone? Pick your speaker and tap Test. If you hear the beep, your speaker works and the problem is on the other person&apos;s side.</small>
            {speakers.length > 0 && (
              <select className="input" value={speaker} aria-label="Speaker" onChange={(e) => { setSpeaker(e.target.value); localStorage.setItem("rc-speaker", e.target.value); p.onSpeaker(e.target.value); }}>
                <option value="">Default speaker</option>
                {speakers.map((d, i) => (
                  <option key={d.id} value={d.id}>
                    {d.label || `Speaker ${i + 1}`}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => void testBeep(speaker).then((ok) => p.onToast(ok ? "You should hear two beeps." : "Tap anywhere on the page, then test again. Your browser blocks sound until you do."))}>
              🔊 Test my speaker
            </button>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ width: 90 }}>All sounds</span>
            {vol("master")}
          </label>
          {CATS.map((c) => (
            <div key={c.id} style={{ display: "grid", gap: 4 }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <b style={{ width: 90 }}>{c.label}</b>
                {vol(c.id)}
              </label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {SFX.filter((x) => x.cat === c.id).map((x) => (
                  <button key={x.id} type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: 13 }} onClick={() => (p.host ? broadcast(x.id) : preview(x.id))} title={p.host ? "Plays for everyone" : "Preview"}>
                    ▶ {x.label}
                  </button>
                ))}
                {assets.sounds.filter((x) => !x.slug && x.category === c.id).map((x) => (
                  <button key={x.id} type="button" className="btn btn-ghost" style={{ padding: "4px 10px", fontSize: 13 }} onClick={() => (p.host ? broadcast(x.id, c.id) : preview(x.id, c.id))} title={p.host ? "Plays for everyone" : "Preview"}>
                    ▶ {x.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <small className="text-muted">{p.host ? "As host, tapping a sound plays it for everyone watching (they can mute sound effects). " : "Tap to preview. "}Every sound is made fresh by your browser, so nothing is downloaded and nothing is copyrighted.</small>
        </>
      )}
    </div>
  );
}
