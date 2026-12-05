"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";

type Asset = { id: string; kind: "background" | "sound" | "sticker"; pack_id?: string | null; name: string; slug: string | null; category: string | null; mime: string; size: number; active: boolean; scan?: "pending" | "clean" | "error" };
type Pack = { id: string; name: string; emojis: string; active: boolean };
const CATS = [
  ["welcome", "Welcome"],
  ["celebrate", "Celebration"],
  ["gift", "Gifts"],
  ["interact", "Interaction"],
] as const;

/** Admin: background pictures, sound effects and reaction packs for lives. Uploads are checked on the server before they are kept. */
export default function AdminLiveAssets() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [msg, setMsg] = useState("");
  const [kind, setKind] = useState<"background" | "sound">("background");
  const [name, setName] = useState("");
  const [cat, setCat] = useState<(typeof CATS)[number][0]>("celebrate");
  const [busy, setBusy] = useState(false);
  const [packName, setPackName] = useState("");
  const [packEmojis, setPackEmojis] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const stickerFile = useRef<Record<string, HTMLInputElement | null>>({});

  const load = useCallback(() => {
    api<{ assets: Asset[]; packs: Pack[] }>("/admin/live-assets")
      .then((r) => {
        setAssets(r.assets);
        setPacks(r.packs);
      })
      .catch((e) => setMsg((e as Error).message));
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  async function upload() {
    const f = file.current?.files?.[0];
    if (!f || !name.trim()) return setMsg("Choose a file and give it a name.");
    setBusy(true);
    await run(async () => {
      const res = await fetch("/api/admin/live-assets", { method: "POST", headers: { "content-type": f.type || "application/octet-stream", "x-kind": kind, "x-name": encodeURIComponent(name), "x-category": cat }, body: f });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(d.error ?? "Upload failed.", res.status);
      setName("");
      if (file.current) file.current.value = "";
    }, "Uploaded ✓ It is being checked by the virus scanner and switches on by itself when it is clean (about a minute).");
    setBusy(false);
  }
  async function addSticker(packId: string) {
    const f = stickerFile.current[packId]?.files?.[0];
    if (!f) return setMsg("Choose a picture (PNG or WebP, up to 200 KB).");
    await run(async () => {
      const res = await fetch("/api/admin/live-assets", { method: "POST", headers: { "content-type": f.type || "application/octet-stream", "x-kind": "sticker", "x-pack": packId, "x-name": encodeURIComponent(f.name.replace(/\.[a-z0-9]+$/i, "")) }, body: f });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(d.error ?? "Upload failed.", res.status);
      const el = stickerFile.current[packId];
      if (el) el.value = "";
    }, "Sticker uploaded ✓ It switches on after the virus scan (about a minute).");
  }
  const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

  return (
    <div className="admin-table">
      {msg && <p role="status">{msg}</p>}
      <div className="biz-card" style={{ gap: 8 }}>
        <strong>Upload a background or sound</strong>
        <small className="text-muted">Pictures: PNG, JPEG or WebP up to 2 MB. Sounds: MP3, OGG, WAV or M4A up to 1 MB. Only use pictures and sounds you made or are licensed to use. Files are checked by their real contents, and anything that is not a plain picture or sound is refused.</small>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className="input" style={{ width: 150 }} value={kind} onChange={(e) => setKind(e.target.value as "background" | "sound")} aria-label="Type">
            <option value="background">Background</option>
            <option value="sound">Sound effect</option>
          </select>
          {kind === "sound" && (
            <select className="input" style={{ width: 150 }} value={cat} onChange={(e) => setCat(e.target.value as typeof cat)} aria-label="Sound category">
              {CATS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          )}
          <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="Name (e.g. Golden palace)" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        </div>
        <input ref={file} type="file" accept={kind === "background" ? "image/png,image/jpeg,image/webp" : "audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/x-m4a"} aria-label="File" />
        <button type="button" className="btn btn-primary" disabled={busy} onClick={upload}>
          {busy ? "Checking and uploading…" : "Upload"}
        </button>
      </div>

      <strong style={{ marginTop: 8 }}>Backgrounds ({assets.filter((a) => a.kind === "background").length})</strong>
      {assets.filter((a) => a.kind === "background").length === 0 && <p className="text-muted">None uploaded yet. The built-in backgrounds are always available.</p>}
      {assets
        .filter((a) => a.kind === "background")
        .map((a) => (
          <div key={a.id} className="admin-user">
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/live-assets/${a.id}/file`} alt="" width={64} height={40} style={{ objectFit: "cover", borderRadius: 8, opacity: a.active ? 1 : 0.4 }} />
              <div>
                <strong>{a.name}</strong>
                <small className="text-muted" style={{ display: "block" }}>
                  {kb(a.size)} · {a.scan === "pending" ? "being scanned for viruses…" : a.scan === "error" ? "scan failed, kept off" : a.active ? "on" : "off"}
                </small>
              </div>
            </div>
            <div className="admin-actions">
              <button type="button" className="btn btn-secondary" onClick={() => run(() => api(`/admin/live-assets/${a.id}`, { method: "PATCH", body: { active: !a.active } }), a.active ? "Switched off." : "Switched on.")}>
                {a.active ? "Switch off" : "Switch on"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => window.confirm(`Delete ${a.name}?`) && run(() => api(`/admin/live-assets/${a.id}`, { method: "DELETE" }), "Deleted.")}>
                Delete
              </button>
            </div>
          </div>
        ))}

      <strong style={{ marginTop: 8 }}>Sound effects ({assets.filter((a) => a.kind === "sound").length})</strong>
      {assets.filter((a) => a.kind === "sound").length === 0 && <p className="text-muted">None uploaded yet. The built-in effects (made by the browser) are always available.</p>}
      {assets
        .filter((a) => a.kind === "sound")
        .map((a) => (
          <div key={a.id} className="admin-user">
            <div>
              <strong>{a.name}</strong> <span className="role-tag">{CATS.find(([v]) => v === a.category)?.[1]}</span>
              <small className="text-muted" style={{ display: "block" }}>
                {kb(a.size)} · {a.scan === "pending" ? "being scanned for viruses…" : a.scan === "error" ? "scan failed, kept off" : a.active ? "on" : "off"}
              </small>
              <audio controls preload="none" src={`/api/live-assets/${a.id}/file`} style={{ height: 32, marginTop: 4 }} />
            </div>
            <div className="admin-actions">
              <button type="button" className="btn btn-secondary" onClick={() => run(() => api(`/admin/live-assets/${a.id}`, { method: "PATCH", body: { active: !a.active } }), a.active ? "Switched off." : "Switched on.")}>
                {a.active ? "Switch off" : "Switch on"}
              </button>
              {!a.slug && (
                <button type="button" className="btn btn-ghost" onClick={() => window.confirm(`Delete ${a.name}?`) && run(() => api(`/admin/live-assets/${a.id}`, { method: "DELETE" }), "Deleted.")}>
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}

      <div className="biz-card" style={{ gap: 8, marginTop: 8 }}>
        <strong>New reaction pack</strong>
        <small className="text-muted">A name and up to 12 emoji. Hosts can pick a pack for the reaction bar of their live.</small>
        <input className="input" placeholder="Pack name (e.g. Royal)" maxLength={40} value={packName} onChange={(e) => setPackName(e.target.value)} aria-label="Pack name" />
        <input className="input" placeholder="Paste emoji, e.g. 👑 💎 🏆 🔥" value={packEmojis} onChange={(e) => setPackEmojis(e.target.value)} aria-label="Emoji" />
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => run(() => api("/admin/live-packs", { body: { name: packName, emojis: packEmojis } }).then(() => (setPackName(""), setPackEmojis(""))), "Pack created ✓")}
        >
          Create pack
        </button>
      </div>
      <strong style={{ marginTop: 8 }}>Reaction packs ({packs.length})</strong>
      {packs.map((k) => (
        <div key={k.id} className="admin-user" style={{ flexWrap: "wrap" }}>
          <div>
            <strong>{k.name}</strong>
            <small className="text-muted" style={{ display: "block" }}>
              {k.emojis} · {k.active ? "on" : "off"}
            </small>
          </div>
          <div className="admin-actions">
            <button type="button" className="btn btn-secondary" onClick={() => run(() => api(`/admin/live-packs/${k.id}`, { method: "PATCH", body: { active: !k.active } }), k.active ? "Switched off." : "Switched on.")}>
              {k.active ? "Switch off" : "Switch on"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => window.confirm(`Delete the ${k.name} pack?`) && run(() => api(`/admin/live-packs/${k.id}`, { method: "DELETE" }), "Deleted.")}>
              Delete
            </button>
          </div>
          <div style={{ flexBasis: "100%", display: "grid", gap: 6 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {assets.filter((a) => a.kind === "sticker" && a.pack_id === k.id).map((a) => (
                <span key={a.id} style={{ position: "relative", opacity: a.active ? 1 : 0.4 }} title={a.scan === "pending" ? "being scanned…" : a.name}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/live-assets/${a.id}/file`} alt={a.name} width={36} height={36} style={{ objectFit: "contain" }} />
                  <button type="button" aria-label={`Delete ${a.name}`} onClick={() => run(() => api(`/admin/live-assets/${a.id}`, { method: "DELETE" }), "Deleted.")} style={{ position: "absolute", top: -6, right: -6, borderRadius: 8, border: 0, background: "rgba(0,0,0,.7)", color: "#fff", fontSize: 10, cursor: "pointer" }}>
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <input ref={(el) => { stickerFile.current[k.id] = el; }} type="file" accept="image/png,image/webp,image/jpeg" aria-label={`Sticker for ${k.name}`} />
              <button type="button" className="btn btn-secondary" onClick={() => void addSticker(k.id)}>
                Add sticker
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
