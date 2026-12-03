"use client";

import { useState } from "react";
import { X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { api, type ChatMessage, type Conversation } from "@/lib/api";

/** Pick up to 5 chats to forward a message to. */
export default function ForwardDialog({ message, convs, onClose, onDone, send }: { message: ChatMessage; convs: Conversation[]; onClose: () => void; onDone: (n: number) => void; send?: (ids: string[]) => Promise<number> }) {
  const [sel, setSel] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 5 ? [...s, id] : s));
  async function go() {
    try {
      const n = send ? await send(sel) : (await api<{ sent: number }>("/forward", { body: { messageId: message.id, conversationIds: sel } })).sent;
      onDone(n);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <aside className="group-panel" aria-label="Forward message" style={{ position: "fixed", zIndex: 40 }}>
      <div className="pane-head">
        <h2>Forward to…</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <p className="text-muted" style={{ padding: "0 16px" }}>{message.body.slice(0, 80) || "Attachment"}</p>
      {convs.map((c) => (
        <button key={c.id} type="button" className="row" aria-pressed={sel.includes(c.id)} onClick={() => toggle(c.id)} style={sel.includes(c.id) ? { background: "rgba(111,134,255,.2)" } : undefined}>
          <Avatar name={c.other.displayName} size={38} userId={c.kind === "direct" ? c.other.id : undefined} v={c.other.avatarV} />
          <div className="row-main">
            <div className="row-top">
              <span>{c.other.displayName}</span>
              {sel.includes(c.id) && <span>✓</span>}
            </div>
          </div>
        </button>
      ))}
      {err && <p role="alert" style={{ padding: 16, color: "var(--danger)" }}>{err}</p>}
      <div style={{ padding: 16 }}>
        <button className="btn btn-primary" style={{ width: "100%" }} disabled={!sel.length} onClick={go}>
          Send to {sel.length || ""} chat{sel.length === 1 ? "" : "s"}
        </button>
      </div>
    </aside>
  );
}
