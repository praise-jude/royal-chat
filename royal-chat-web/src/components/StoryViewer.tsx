"use client";

import { useEffect, useState } from "react";
import { Eye, Heart, Trash2, X } from "lucide-react";
import { ago, api, timeLabel, type StatusGroup } from "@/lib/api";
import Avatar from "./Avatar";

type Viewer = { id: string; username: string; displayName: string; avatarV: number; at: string; likedAt: string | null };

export default function StoryViewer({ group, onClose, onChanged }: { group: StatusGroup; onClose: () => void; onChanged: () => void }) {
  const [i, setI] = useState(0);
  const [items, setItems] = useState(group.statuses);
  const [viewers, setViewers] = useState<Viewer[] | null>(null);
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState("");
  const [sent, setSent] = useState("");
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

  async function sendReply() {
    const text = reply.trim();
    if (!text) return;
    try {
      await api(`/updates/${cur.id}/reply`, { body: { text } });
      setReply("");
      setSent("Sent ✓");
    } catch (e) {
      setSent((e as Error).message);
    }
    setTimeout(() => setSent(""), 2500);
  }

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
            <>
              <input
                className="input"
                style={{ flex: 1, minWidth: 0 }}
                placeholder="Reply privately…"
                aria-label="Reply to this status"
                maxLength={1000}
                value={reply}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendReply()}
              />
              {reply.trim() && (
                <button type="button" className="btn btn-primary" onClick={sendReply}>
                  Send
                </button>
              )}
              {sent && <small role="status">{sent}</small>}
            <button type="button" className={`btn ${cur.liked ? "btn-primary" : "btn-secondary"}`} aria-pressed={cur.liked} onClick={like}>
              <Heart size={16} fill={cur.liked ? "currentColor" : "none"} /> {cur.liked ? "Liked" : "Like"} {cur.likes > 0 ? `· ${cur.likes}` : ""}
            </button>
            </>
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

