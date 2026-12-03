"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { ApiError, api, type Me } from "@/lib/api";

/** Edit my name, "about" line and profile photo. */
export default function ProfilePanel({ onClose, onSaved }: { onClose: () => void; onSaved: (u: Me) => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ user: Me }>("/me").then((r) => {
      setMe(r.user);
      setName(r.user.displayName);
      setAbout(r.user.about ?? "");
    });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ user: Me }>("/me", { method: "PATCH", body: { displayName: name, about } });
      setMe(r.user);
      onSaved(r.user);
      setMsg("Saved.");
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function photo(f: File) {
    setMsg("");
    try {
      const res = await fetch("/api/me/avatar", { method: "PUT", headers: { "content-type": f.type }, body: f });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(d.error ?? "Upload failed.", res.status);
      const u = { ...me!, avatarV: d.avatarV };
      setMe(u);
      onSaved(u);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <aside className="group-panel" aria-label="My profile" style={{ position: "fixed", zIndex: 40 }}>
      <div className="pane-head">
        <h2>Profile</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close profile" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {me && (
        <form className="group-body" onSubmit={save} style={{ padding: 16, display: "grid", gap: 12 }}>
          <div style={{ display: "grid", placeItems: "center", gap: 8 }}>
            <Avatar name={me.displayName} size={96} userId={me.id} v={me.avatarV} />
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void photo(f); }} />
            <button type="button" className="btn btn-ghost" onClick={() => file.current?.click()}>
              <Camera size={16} /> Change photo
            </button>
            {(me.avatarV ?? 0) > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => api<{ avatarV: number }>("/me/avatar", { method: "DELETE" }).then(() => { const u = { ...me, avatarV: 0 }; setMe(u); onSaved(u); })}>
                Remove photo
              </button>
            )}
          </div>
          <label>
            <span className="text-muted">Name</span>
            <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span className="text-muted">About</span>
            <input className="input" value={about} maxLength={140} placeholder="Hey there! I am using Royal Chat." onChange={(e) => setAbout(e.target.value)} />
          </label>
          <p className="text-muted">@{me.username}</p>
          <button className="btn btn-primary" type="submit" disabled={!name.trim()}>
            Save
          </button>
          {msg && <p role="status">{msg}</p>}
        </form>
      )}
    </aside>
  );
}
