"use client";

import { useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Music, Search, Video, X } from "lucide-react";
import { api, fileSize, shortTime } from "@/lib/api";

type R = { id: number; conversationId: string; chat: string; mine: boolean; body: string; at: string; attachment: { id: string; name: string; mime: string; size: number } | null };
const TYPES = [
  ["all", "Everything"],
  ["photos", "Photos"],
  ["videos", "Videos"],
  ["audio", "Audio"],
  ["docs", "Documents"],
] as const;

/** Search messages, photos, videos, audio and documents (by file name and caption) across all chats. */
export default function SearchAll({ onOpen, onClose }: { onOpen: (conversationId: string, messageId: number) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number][0]>("all");
  const [res, setRes] = useState<R[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!q.trim() && type === "all") {
      const t0 = setTimeout(() => setRes([]), 0);
      return () => clearTimeout(t0);
    }
    const t = setTimeout(() => {
      setBusy(true);
      api<{ results: R[] }>(`/search?q=${encodeURIComponent(q.trim())}&type=${type}`)
        .then((r) => setRes(r.results))
        .catch(() => setRes([]))
        .finally(() => setBusy(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q, type]);
  const icon = (mime: string) => (mime.startsWith("image/") ? <ImageIcon size={18} /> : mime.startsWith("video/") ? <Video size={18} /> : mime.startsWith("audio/") ? <Music size={18} /> : <FileText size={18} />);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Search everything" onClick={onClose}>
      <div className="modal" style={{ width: "min(560px, 100%)" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Search size={18} />
          <input className="input" style={{ flex: 1 }} autoFocus placeholder="Search messages, photos, files…" aria-label="Search everything" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Close search" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="chat-tabs" role="tablist" aria-label="Search type">
          {TYPES.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={type === k} onClick={() => setType(k)}>
              {label}
            </button>
          ))}
        </div>
        <div style={{ maxHeight: "50dvh", overflowY: "auto", display: "grid", gap: 2 }}>
          {busy && <small className="text-muted">Searching…</small>}
          {!busy && res.length === 0 && (q.trim() || type !== "all") && <p className="text-muted">Nothing found. Secure (encrypted) and locked chats aren&apos;t searched, and file contents aren&apos;t read, only file names and captions.</p>}
          {res.map((r) => (
            <button key={r.id} type="button" className="row" onClick={() => onOpen(r.conversationId, r.id)}>
              <div className="row-main">
                <div className="row-top">
                  <span>
                    {r.attachment && icon(r.attachment.mime)} {r.chat}
                  </span>
                  <span className="row-time text-muted">{shortTime(r.at)}</span>
                </div>
                <div className="row-preview text-muted">
                  {r.attachment ? `${r.attachment.name} · ${fileSize(r.attachment.size)}${r.body ? " · " + r.body : ""}` : `${r.mine ? "You: " : ""}${r.body}`}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
