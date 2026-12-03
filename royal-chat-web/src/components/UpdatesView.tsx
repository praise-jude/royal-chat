"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Heart, ImagePlus, Megaphone, Plus, Trash2, X } from "lucide-react";
import { STATUS_BGS, ago, api, shortTime, timeLabel, type Community, type StatusGroup } from "@/lib/api";
import Avatar from "./Avatar";

type Viewer = { id: string; username: string; displayName: string; avatarV: number; at: string; likedAt: string | null };

function Story({ group, onClose, onChanged }: { group: StatusGroup; onClose: () => void; onChanged: () => void }) {
  const [i, setI] = useState(0);
  const [items, setItems] = useState(group.statuses);
  const [viewers, setViewers] = useState<Viewer[] | null>(null);
  const [paused, setPaused] = useState(false);
  const cur = items[Math.min(i, items.length - 1)];

  // Mark as seen; move on by itself after 6 seconds.
  useEffect(() => {
    if (!cur) return;
    if (!group.mine && !cur.viewed) void api(`/updates/${cur.id}/view`, { method: "POST", body: {} }).then(onChanged).catch(() => {});
  }, [cur, group.mine, onChanged]);
  useEffect(() => {
    if (paused || !cur) return;
    const t = setTimeout(() => (i < items.length - 1 ? setI(i + 1) : onClose()), 6000);
    return () => clearTimeout(t);
  }, [i, items.length, paused, onClose, cur]);

  async function like() {
    if (!cur) return;
    const r = await api<{ liked: boolean; likes: number }>(`/updates/${cur.id}/like`, { method: cur.liked ? "DELETE" : "PUT" }).catch(() => null);
    if (r) setItems((xs) => xs.map((x) => (x.id === cur.id ? { ...x, liked: r.liked, likes: r.likes } : x)));
  }
  async function showViewers() {
    setPaused(true);
    const r = await api<{ viewers: Viewer[] }>(`/updates/${cur.id}/viewers`).catch(() => ({ viewers: [] as Viewer[] }));
    setViewers(r.viewers);
  }
  async function remove() {
    if (!window.confirm("Delete this status?")) return;
    await api(`/updates/${cur.id}/photo`, { method: "DELETE" }).catch(() => {});
    onChanged();
    if (items.length <= 1) return onClose();
    setItems((xs) => xs.filter((x) => x.id !== cur.id));
    setI(0);
  }
  if (!cur) return null;
  return (
    <div className="story" role="dialog" aria-label={`${group.user.displayName}'s status`}>
      <div className="story-card">
        <div className="story-bars" aria-hidden>
          {items.map((x, k) => (
            <i key={x.id} className={k < i ? "done" : k === i ? "now" : ""} />
          ))}
        </div>
        <div className="story-head">
          <Avatar name={group.user.displayName} size={38} userId={group.user.id} v={group.user.avatarV} />
          <div style={{ minWidth: 0 }}>
            <strong>{group.mine ? "Your status" : group.user.displayName}</strong>
            <small style={{ display: "block", opacity: 0.8 }}>
              {timeLabel(cur.at)} · {ago(cur.at)}
            </small>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" style={{ marginLeft: "auto" }} aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <button type="button" className={`story-body bg-${cur.photo ? "photo" : (cur.bg ?? "night")}`} aria-label="Next status" onClick={() => (i < items.length - 1 ? setI(i + 1) : onClose())} onPointerDown={() => setPaused(true)} onPointerUp={() => !viewers && setPaused(false)}>
          {cur.photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/updates/${cur.id}/photo`} alt="" />
          )}
          {cur.body && <span className={cur.photo ? "story-caption" : "story-text"}>{cur.body}</span>}
        </button>
        <div className="story-foot">
          {group.mine ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={showViewers}>
                <Eye size={16} /> Seen by {cur.views}
              </button>
              <span className="text-muted">
                <Heart size={14} style={{ verticalAlign: "-2px" }} /> {cur.likes}
              </span>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Delete status" onClick={remove} style={{ marginLeft: "auto" }}>
                <Trash2 size={18} />
              </button>
            </>
          ) : (
            <button type="button" className={`btn ${cur.liked ? "btn-primary" : "btn-secondary"}`} aria-pressed={cur.liked} onClick={like}>
              <Heart size={16} fill={cur.liked ? "currentColor" : "none"} /> {cur.liked ? "Liked" : "Like"} {cur.likes > 0 ? `· ${cur.likes}` : ""}
            </button>
          )}
        </div>
        {viewers && (
          <div className="story-viewers" role="dialog" aria-label="Who saw your status">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <strong>Seen by {viewers.length}</strong>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Close list" onClick={() => { setViewers(null); setPaused(false); }}>
                <X size={18} />
              </button>
            </div>
            {viewers.length === 0 && <p className="text-muted">No one has seen this yet.</p>}
            {viewers.map((v) => (
              <div key={v.id} className="row" style={{ cursor: "default" }}>
                <Avatar name={v.displayName} size={38} userId={v.id} v={v.avatarV} />
                <div className="row-main">
                  <div className="row-top">
                    <span>
                      {v.displayName} {v.likedAt && <Heart size={13} fill="#ff5a7a" color="#ff5a7a" aria-label="Liked" />}
                    </span>
                  </div>
                  <div className="row-preview text-muted">
                    {timeLabel(v.at)} · {ago(v.at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function UpdatesView() {
  const [groups, setGroups] = useState<StatusGroup[]>([]);
  const [channels, setChannels] = useState<Community[]>([]);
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
