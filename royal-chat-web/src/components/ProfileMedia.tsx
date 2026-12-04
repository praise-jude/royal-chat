"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Coins as CoinsIcon, Music, Plus, Star, Trash2 } from "lucide-react";
import { ApiError, api, type PublicProfile, type Wallet } from "@/lib/api";

async function putFile(path: string, method: "POST" | "PUT", file: File, headers: Record<string, string> = {}) {
  const res = await fetch(`/api${path}`, { method, headers: { "content-type": file.type, ...headers }, body: file });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(d.error ?? "Upload failed.", res.status);
}

/** Edit my profile pictures and profile song, and see my coins. */
export default function ProfileMedia({ userId }: { userId: string }) {
  const [p, setP] = useState<PublicProfile | null>(null);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");
  const pics = useRef<HTMLInputElement>(null);
  const song = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api<PublicProfile>(`/users/${userId}/profile`).then(setP).catch(() => {});
  }, [userId]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function run(fn: () => Promise<unknown>, done = "") {
    setMsg("");
    setOk("");
    try {
      await fn();
      if (done) setOk(done);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div style={{ display: "grid", gap: 12, width: "100%" }}>
      <hr style={{ width: "100%", opacity: 0.2 }} />
      <h3>My pictures</h3>
      <p className="text-muted">Pictures are saved as soon as you add them. Tap the ⭐ on a picture to use it as your <b>profile picture</b> (the round photo next to your name). Up to 12 pictures show on your profile.</p>
      {ok && <p role="status" style={{ color: "var(--success, #3ddc84)", margin: 0 }}>{ok}</p>}
      <input ref={pics} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ""; void run(async () => { for (const f of fs) await putFile("/me/gallery", "POST", f); }, fs.length > 1 ? "Pictures saved ✓" : "Picture saved ✓"); }} />
      <div className="gallery-grid">
        {p?.gallery.map((g) => (
          <span key={g.id} style={{ position: "relative", aspectRatio: "1", borderRadius: 12, overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/gallery/${g.id}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Use as my profile picture" title="Use as my profile picture" onClick={() => run(() => api(`/me/gallery/${g.id}`, { body: {} }), "Saved as your profile picture ✓")} style={{ position: "absolute", top: 2, left: 2, width: 28, height: 28, minHeight: 0, background: "rgba(0,0,0,.6)", borderRadius: "50%" }}>
              <Star size={14} />
            </button>
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Remove picture" onClick={() => run(() => api(`/me/gallery/${g.id}`, { method: "DELETE" }))} style={{ position: "absolute", top: 2, right: 2, width: 28, height: 28, minHeight: 0, background: "rgba(0,0,0,.6)", borderRadius: "50%" }}>
              <Trash2 size={14} />
            </button>
          </span>
        ))}
        {(p?.gallery.length ?? 0) < 12 && (
          <button type="button" aria-label="Add pictures" onClick={() => pics.current?.click()} style={{ all: "unset", cursor: "pointer", aspectRatio: "1", display: "grid", placeItems: "center", borderRadius: 12, border: "2px dashed rgba(255,255,255,.3)" }}>
            <Plus size={26} />
          </button>
        )}
      </div>

      <h3>Profile song</h3>
      <p className="text-muted">Add a song that plays when people open your profile (MP3 or M4A, up to 8 MB).</p>
      <input ref={song} type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(() => putFile("/me/music", "PUT", f, { "x-title": encodeURIComponent(f.name) }), "Profile song saved ✓"); }} />
      {p?.music ? (
        <>
          <p style={{ margin: 0 }}>🎵 {p.music.title}</p>
          <audio controls preload="none" src={`/api/users/${userId}/music?v=${encodeURIComponent(p.music.title)}`} style={{ width: "100%" }} />
          <button type="button" className="btn btn-ghost" onClick={() => run(() => api("/me/music", { method: "DELETE" }))}>
            Remove song
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-secondary" onClick={() => song.current?.click()}>
          <Music size={16} /> Choose a song
        </button>
      )}
      {p?.music && (
        <button type="button" className="btn btn-secondary" onClick={() => song.current?.click()}>
          Change song
        </button>
      )}

      {p && p.gifts.length > 0 && (
        <>
          <h3>Gifts I received</h3>
          <div className="gift-received">
            {p.gifts.map((g) => (
              <span key={g.id} title={g.name}>
                {g.emoji} <b>{g.count}</b>
              </span>
            ))}
          </div>
        </>
      )}
      <h3>My coins</h3>
      <Coins />
      {msg && <p role="alert" style={{ color: "var(--danger)" }}>{msg}</p>}
    </div>
  );
}

function Coins() {
  const [w, setW] = useState<Wallet | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api<Wallet>("/wallet").then(setW).catch(() => {});
  }, []);
  async function claim() {
    try {
      const r = await api<{ coins: number; claimed: number }>("/wallet/daily", { body: {} });
      setW((x) => (x ? { ...x, coins: r.coins, canClaim: false } : x));
      setMsg(`+${r.claimed} free coins!`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <span className="gift-coins">
        <CoinsIcon size={16} /> {w?.coins ?? "…"} coins
      </span>
      {w?.canClaim ? (
        <button type="button" className="btn btn-secondary" onClick={claim}>
          Claim +{w.dailyCoins} free coins
        </button>
      ) : (
        <span className="text-muted">Come back tomorrow for more free coins.</span>
      )}
      {msg && <span role="status" className="text-muted">{msg}</span>}
    </div>
  );
}
