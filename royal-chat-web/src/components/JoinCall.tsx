"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Phone, Video } from "lucide-react";
import { useCall } from "@/components/CallProvider";
import { api } from "@/lib/api";

type Info = { active: boolean; count?: number; video?: boolean; title?: string; max?: number };

/** What a call link opens: who is in the call, and a button to join. */
export default function JoinCall({ id }: { id: string }) {
  const calls = useCall();
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    const load = () => api<Info>(`/group-calls?conversationId=${encodeURIComponent(id)}`).then(setInfo).catch(() => setInfo({ active: false }));
    const t0 = setTimeout(load, 0);
    const iv = setInterval(load, 4000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, [id]);
  return (
    <section className="page" style={{ display: "grid", placeItems: "center", textAlign: "center", padding: 24, gap: 12, alignContent: "center" }} aria-label="Join call">
      {!info && <p className="text-muted">Checking the call…</p>}
      {info && !info.active && (
        <>
          <h2>This call has ended</h2>
          <Link href="/calls" className="btn btn-primary">Go to Calls</Link>
        </>
      )}
      {info?.active && (
        <>
          <div style={{ fontSize: 56 }}>👥</div>
          <h2 style={{ margin: 0 }}>{info.title || "Group call"}</h2>
          <p className="text-muted">
            {info.count} in the call · {info.video ? "video" : "voice"} · up to {info.max} people
          </p>
          <button type="button" className="btn btn-primary" disabled={!!calls?.inCall} onClick={() => calls?.startGroupCall(id, info.title || "Group call", info.video !== false)}>
            {info.video ? <Video size={16} /> : <Phone size={16} />} Join call
          </button>
        </>
      )}
    </section>
  );
}
