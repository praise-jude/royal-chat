"use client";

import { useEffect, useState } from "react";
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from "lucide-react";
import Avatar from "@/components/Avatar";
import PeoplePicker from "@/components/PeoplePicker";
import { useCall } from "@/components/CallProvider";
import { api, shortTime } from "@/lib/api";

type Item = { id: string; conversationId: string | null; video: boolean; at: string; secs: number; outcome: "answered" | "missed" | "declined"; outgoing: boolean; peer: { id: string; name: string; avatarV: number } };

/** Your real call history. Tap a row to call that person back. */
export default function CallsView() {
  const calls = useCall();
  const [items, setItems] = useState<Item[] | null>(null);
  const [picking, setPicking] = useState<"video" | "voice" | null>(null);
  useEffect(() => {
    const load = () => api<{ calls: Item[] }>("/calls/history").then((r) => setItems(r.calls)).catch(() => setItems((x) => x ?? []));
    const t0 = setTimeout(load, 0);
    const iv = setInterval(load, 15000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, []);
  const detail = (c: Item) => {
    const kind = c.video ? "video" : "voice";
    if (c.outcome === "missed") return c.outgoing ? `No answer (${kind})` : `Missed ${kind} call`;
    if (c.outcome === "declined") return c.outgoing ? `Declined (${kind})` : `You declined (${kind})`;
    return `${c.outgoing ? "Outgoing" : "Incoming"} ${kind} · ${Math.floor(c.secs / 60)}:${String(c.secs % 60).padStart(2, "0")}`;
  };
  return (
    <section className="page" aria-labelledby="calls-title">
      <div className="pane-head">
        <h2 id="calls-title">Calls</h2>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "8px 16px" }}>
        <button type="button" className="btn btn-primary" disabled={!!calls?.inCall} onClick={() => setPicking("video")}>
          <Video size={16} /> New video conference
        </button>
        <button type="button" className="btn btn-secondary" disabled={!!calls?.inCall} onClick={() => setPicking("voice")}>
          <Phone size={16} /> New voice conference
        </button>
      </div>
      {picking && (
        <PeoplePicker
          title={picking === "video" ? "New video conference" : "New voice conference"}
          confirm="Call"
          max={5}
          onClose={() => setPicking(null)}
          onPick={(ids) => {
            const video = picking === "video";
            setPicking(null);
            void calls?.startConference(ids, video);
          }}
        />
      )}
      <div className="rows">
        {items === null && <p className="text-muted" style={{ padding: 16 }}>Loading…</p>}
        {items?.length === 0 && <p className="text-muted" style={{ padding: 16 }}>No calls yet. Open a chat and tap the phone or video button to call someone.</p>}
        {items?.map((c) => {
          const missed = c.outcome === "missed" && !c.outgoing;
          return (
            <div key={c.id} className="row">
              <Avatar name={c.peer.name} size={46} userId={c.peer.id} v={c.peer.avatarV} />
              <div className="row-main">
                <div className="row-top">
                  <span>{c.peer.name}</span>
                </div>
                <div className={`row-preview ${missed ? "" : "text-muted"}`} style={missed ? { color: "var(--danger, #ff6b7a)" } : undefined}>
                  {missed ? <PhoneMissed size={13} aria-hidden style={{ verticalAlign: -2, marginRight: 4 }} /> : c.outgoing ? <PhoneOutgoing size={13} aria-hidden style={{ verticalAlign: -2, marginRight: 4 }} /> : <PhoneIncoming size={13} aria-hidden style={{ verticalAlign: -2, marginRight: 4 }} />}
                  {detail(c)} · {shortTime(c.at)}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" aria-label={`Call ${c.peer.name} back`} disabled={!c.conversationId || !!calls?.inCall} onClick={() => c.conversationId && void calls?.startCall(c.conversationId, c.video)}>
                {c.video ? <Video size={20} strokeWidth={1.8} /> : <Phone size={20} strokeWidth={1.8} />}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
