"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Megaphone, Plus } from "lucide-react";
import { STATUS_BGS, ago, api, peek, shortTime, type Community, type StatusGroup } from "@/lib/api";
import Avatar from "./Avatar";
import Story from "./StoryViewer";

export default function UpdatesView() {
  const [groups, setGroups] = useState<StatusGroup[]>(() => peek<{ groups: StatusGroup[] }>("/updates")?.groups ?? []);
  const [channels, setChannels] = useState<Community[]>(() => peek<{ communities: Community[] }>("/communities")?.communities.filter((x) => x.joined && x.last) ?? []);
  const [viewing, setViewing] = useState<StatusGroup | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [bg, setBg] = useState<string>("violet");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [g, c] = await Promise.all([api<{ groups: StatusGroup[] }>("/updates"), api<{ communities: Community[] }>("/communities")]);
      setGroups(g.groups);
      setChannels(c.communities.filter((x) => x.joined && x.last));
    } catch {
      /* next poll retries */
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 10000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  useEffect(() => {
    if (!photo) return;
    const u = URL.createObjectURL(photo);
    const t = setTimeout(() => setPreview(u), 0);
    return () => {
      clearTimeout(t);
      URL.revokeObjectURL(u);
    };
  }, [photo]);

  function reset() {
    setDraft("");
    setPhoto(null);
    setPreview(null);
    setComposing(false);
    setError("");
  }

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (photo) {
        const res = await fetch("/api/updates/photo", { method: "POST", headers: { "content-type": photo.type, "x-body": encodeURIComponent(draft.trim()) }, body: photo });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error ?? "Upload failed.");
      } else {
        await api("/updates", { body: { body: draft, bg } });
      }
      reset();
      load();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);

  return (
    <section className="page" aria-labelledby="upd-title">
      <div className="pane-head">
        <h2 id="upd-title">Updates</h2>
      </div>
      <h3 className="section-label">Status</h3>
      <div className="status-row">
        <button type="button" className="status-item" onClick={() => (mine ? setViewing(mine) : setComposing(true))}>
          {mine ? (
            <Avatar name={mine.user.displayName} size={56} ring="seen" userId={mine.user.id} v={mine.user.avatarV} />
          ) : (
            <div className="avatar add" style={{ width: 56, height: 56 }} aria-hidden>
              <Plus size={22} />
            </div>
          )}
          <span>My status</span>
        </button>
        {others.map((g) => {
          const fresh = g.statuses.some((s) => !s.viewed);
          return (
            <button key={g.user.id} type="button" className="status-item" onClick={() => setViewing(g)} aria-label={`${g.user.displayName}'s status, ${fresh ? "new" : "viewed"}`}>
              <Avatar name={g.user.displayName} size={56} ring={fresh ? "new" : "seen"} userId={g.user.id} v={g.user.avatarV} />
              <span>{g.user.displayName.split(" ")[0]}</span>
              <small className="text-muted" style={{ fontSize: 11 }}>
                {ago(g.statuses[g.statuses.length - 1].at)}
              </small>
            </button>
          );
        })}
      </div>
      {others.length === 0 && (
        <p className="text-muted" style={{ padding: "8px 16px 0", margin: 0, fontSize: 13 }}>
          Statuses from people you chat with, your friends and people you follow appear here for 24 hours.
        </p>
      )}

      {composing ? (
        <form className="cards" onSubmit={post}>
          <div className={`status-compose bg-${photo ? "photo" : bg}`}>
            {preview && photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Your picture" />
            )}
            <textarea aria-label="New status" placeholder={photo ? "Add a caption…" : "What's on your mind? (lasts 24 hours)"} maxLength={280} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus rows={photo ? 2 : 4} />
          </div>
          {!photo && (
            <div className="bg-picker" role="group" aria-label="Background">
              {STATUS_BGS.map((b) => (
                <button key={b} type="button" className={`bg-${b}`} aria-label={`${b} background`} aria-pressed={bg === b} onClick={() => setBg(b)} />
              ))}
            </div>
          )}
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setPhoto(f); }} />
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 13 }}>
              {error}
            </p>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-primary" disabled={busy || (!draft.trim() && !photo)}>
              {busy ? "Posting…" : "Post status"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => (photo ? (setPhoto(null), setPreview(null)) : file.current?.click())}>
              <ImagePlus size={16} /> {photo ? "Remove photo" : "Add a photo"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={reset}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div style={{ padding: "12px 16px 0", display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={() => setComposing(true)}>
            <Plus size={16} /> Add a status
          </button>
        </div>
      )}

      {viewing && <Story group={viewing} onClose={() => { setViewing(null); load(); }} onChanged={load} />}

      <h3 className="section-label">Channels</h3>
      <div className="rows" style={{ flex: "none" }}>
        {channels.length === 0 && (
          <p className="text-muted" style={{ padding: "0 16px" }}>
            Communities you join show their latest post here.
          </p>
        )}
        {channels.map((c) => (
          <div key={c.id} className="row" style={{ cursor: "default" }}>
            <div className="avatar alt" style={{ width: 46, height: 46 }} aria-hidden>
              <Megaphone size={20} />
            </div>
            <div className="row-main">
              <div className="row-top">
                <span>{c.name}</span>
                <span className="row-time text-muted">{c.last ? shortTime(c.last.at) : ""}</span>
              </div>
              <div className="row-preview text-muted">{c.last?.body}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
