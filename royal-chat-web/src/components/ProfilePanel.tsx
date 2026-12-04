"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import ProfileMedia from "@/components/ProfileMedia";
import VerifiedBadge from "@/components/VerifiedBadge";
import { ApiError, api, type Me } from "@/lib/api";
import { recoveryCode, resetKey, restoreKey, type KeyState } from "@/lib/e2e";

/** Edit my name, "about" line and profile photo. */
export default function ProfilePanel({ keyState, onKeyState, onClose, onSaved }: { keyState: KeyState | null; onKeyState: (s: KeyState) => void; onClose: () => void; onSaved: (u: Me) => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [username, setUsername] = useState("");
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState("");

  useEffect(() => {
    api<{ user: Me }>("/me").then((r) => {
      setMe(r.user);
      setName(r.user.displayName);
      setAbout(r.user.about ?? "");
      setUsername(r.user.username);
    });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      const r = await api<{ user: Me }>("/me", { method: "PATCH", body: { displayName: name, about, username } });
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
            {me.verified && (
              <p style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <VerifiedBadge /> Verified account
              </p>
            )}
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
          <label>
            <span className="text-muted">Username</span>
            <input className="input" value={username} maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/^@/, ""))} />
          </label>
          <p className="text-muted">
            {/^u[0-9a-f]{10}$/.test(me.username) ? "Pick a username so friends can find you and start a chat with you." : "People find you and start chats by searching this."}
          </p>
          <button className="btn btn-primary" type="submit" disabled={!name.trim()}>
            Save
          </button>
          {msg && <p role="status">{msg}</p>}
          <ProfileMedia userId={me.id} />
          <hr style={{ width: "100%", opacity: 0.2 }} />
          <h3>Encryption key</h3>
          {keyState === "ready" ? (
            <>
              <p className="text-muted">Secure chats are locked with a key that lives only on this device. Save your recovery code somewhere safe to open them on a new phone or browser.</p>
              <button type="button" className="btn btn-ghost" onClick={() => setShowCode((v) => !v)}>
                {showCode ? "Hide recovery code" : "Show recovery code"}
              </button>
              {showCode && <code style={{ wordBreak: "break-all", userSelect: "all" }}>{recoveryCode(me.id)}</code>}
            </>
          ) : (
            <>
              <p role="alert" style={{ color: "var(--danger)" }}>This device doesn’t have your encryption key. Paste your recovery code to open your secure chats.</p>
              <input className="input" placeholder="Recovery code" value={code} onChange={(e) => setCode(e.target.value)} />
              <button type="button" className="btn btn-primary" disabled={!code.trim()} onClick={() => restoreKey(me.id, code).then((s) => { onKeyState(s); setMsg("Key restored."); }).catch((e) => setMsg((e as Error).message))}>
                Restore key
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => window.confirm("Make a new key? Secure chats made with your old key will stay locked forever.") && resetKey(me.id).then(() => { onKeyState("ready"); setMsg("New key created."); }).catch((e) => setMsg((e as Error).message))}>
                I lost my code — start a new key
              </button>
            </>
          )}
        </form>
      )}
    </aside>
  );
}
