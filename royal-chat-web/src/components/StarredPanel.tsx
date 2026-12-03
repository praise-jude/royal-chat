"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api, shortTime, type Starred } from "@/lib/api";

/** My starred messages across all chats; tapping one opens its chat. */
export default function StarredPanel({ onClose, onOpen }: { onClose: () => void; onOpen: (convId: string) => void }) {
  const [items, setItems] = useState<Starred[] | null>(null);
  useEffect(() => {
    api<{ starred: Starred[] }>("/starred").then((r) => setItems(r.starred)).catch(() => setItems([]));
  }, []);
  return (
    <aside className="group-panel" aria-label="Starred messages" style={{ position: "fixed", zIndex: 40 }}>
      <div className="pane-head">
        <h2>Starred</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close starred" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {items?.length === 0 && <p className="text-muted" style={{ padding: 16 }}>No starred messages yet. Open a message’s menu and choose Star.</p>}
      {items?.map((s) => (
        <button key={s.id} type="button" className="row" onClick={() => onOpen(s.conversationId)}>
          <div className="row-main">
            <div className="row-top">
              <span>{s.chat}</span>
              <span className="row-time text-muted">{shortTime(s.at)}</span>
            </div>
            <div className="row-preview text-muted">
              {s.sender}: {s.body}
            </div>
          </div>
        </button>
      ))}
    </aside>
  );
}
