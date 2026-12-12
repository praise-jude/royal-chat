"use client";

import { useEffect, useState } from "react";
import { Phone, PhoneOff, Video } from "lucide-react";
import { api } from "@/lib/api";
import { playSfx } from "@/lib/sfx";

type Ring = { id: string; title: string; by: string; video: boolean; count: number };

/** The ringing screen for a group or conference call: rings until you answer, decline, or the caller's ring times out. */
export default function IncomingConference({ onAccept }: { onAccept: (c: Ring) => void }) {
  const [ring, setRing] = useState<Ring | null>(null);
  useEffect(() => {
    const check = () => api<{ calls: Ring[] }>("/group-calls/ring").then((r) => setRing(r.calls[0] ?? null)).catch(() => {});
    const t0 = setTimeout(check, 0);
    const iv = setInterval(check, 3000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, []);
  const id = ring?.id;
  useEffect(() => {
    if (!id) return;
    const beep = () => {
      playSfx("invite", 1);
      navigator.vibrate?.([400, 200, 400]);
    };
    beep();
    const iv = setInterval(beep, 2200);
    const old = document.title;
    document.title = "📞 Incoming group call";
    return () => {
      clearInterval(iv);
      navigator.vibrate?.(0);
      document.title = old;
    };
  }, [id]);
  if (!ring) return null;
  return (
    <div role="alertdialog" aria-label="Incoming group call" style={{ position: "fixed", inset: 0, zIndex: 120, background: "radial-gradient(circle at 50% 30%, #1d2563, #070b24)", color: "#fff", display: "grid", placeItems: "center", textAlign: "center", padding: 24 }}>
      <div style={{ display: "grid", gap: 14, justifyItems: "center" }}>
        <div style={{ fontSize: 56 }}>👥</div>
        <strong style={{ fontSize: 26 }}>{ring.title}</strong>
        <span>
          {ring.by} is calling · group {ring.video ? "video" : "voice"} call{ring.count > 0 ? ` · ${ring.count} already in` : ""}
        </span>
        <div style={{ display: "flex", gap: 40, marginTop: 30 }}>
          <button type="button" className="call-btn bad" aria-label="Decline" onClick={() => { void api(`/group-calls/${ring.id}/decline`, { body: {} }).catch(() => {}); setRing(null); }}>
            <PhoneOff size={24} />
          </button>
          <button type="button" className="call-btn good" aria-label="Answer" onClick={() => { const c = ring; setRing(null); onAccept(c); }}>
            {ring.video ? <Video size={24} /> : <Phone size={24} />}
          </button>
        </div>
      </div>
    </div>
  );
}
