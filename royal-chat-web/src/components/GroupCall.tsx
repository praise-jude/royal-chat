"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, PictureInPicture2, Video, VideoOff } from "lucide-react";
import { api } from "@/lib/api";

type Part = { id: string; name: string; joinedAt: number };
type Sig = { n: number; from: string; data: { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: RTCIceCandidateInit } };
type Peer = { pc: RTCPeerConnection; pending: RTCIceCandidateInit[]; state: string };

function Tile({ stream, name, local, state, muted }: { stream: MediaStream | null; name: string; local?: boolean; state?: string; muted?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  const hasVideo = !!stream?.getVideoTracks().some((t) => t.readyState === "live" && t.enabled);
  return (
    <div style={{ position: "relative", borderRadius: 18, overflow: "hidden", background: "#0b0b22", minHeight: 140, display: "grid", placeItems: "center" }}>
      <video ref={ref} autoPlay playsInline muted={local} style={{ width: "100%", height: "100%", objectFit: "cover", transform: local ? "scaleX(-1)" : undefined, opacity: hasVideo ? 1 : 0.15 }} />
      {!hasVideo && <span style={{ position: "absolute", fontSize: 40 }}>{name.slice(0, 1).toUpperCase()}</span>}
      <span style={{ position: "absolute", left: 8, bottom: 8, padding: "2px 8px", borderRadius: 999, background: "rgba(0,0,0,.55)", fontSize: 12 }}>
        {local ? "You" : name}
        {muted ? " 🔇" : ""}
        {state && state !== "connected" ? ` · ${state === "failed" ? "connection lost" : "connecting…"}` : ""}
      </span>
    </div>
  );
}

/** A group video or voice call: everyone is connected straight to everyone else (up to 6 people). */
export default function GroupCall({ convId, title, video, onClose }: { convId: string; title: string; video: boolean; onClose: () => void }) {
  const [parts, setParts] = useState<Part[]>([]);
  const [streams, setStreams] = useState<Record<string, MediaStream>>({});
  const [states, setStates] = useState<Record<string, string>>({});
  const [me, setMe] = useState<{ id: string; name: string } | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(!video);
  const [err, setErr] = useState("");
  const [secs, setSecs] = useState(0);
  const local = useRef<MediaStream | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const myJoin = useRef(0);
  const lastSig = useRef(0);
  const meId = useRef("");
  const closed = useRef(false);
  const startedAt = useRef(0);

  const send = useCallback((to: string, data: unknown) => api(`/group-calls/${convId}/signal`, { body: { to, data } }).catch(() => {}), [convId]);

  const makePeer = useCallback(
    (id: string) => {
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      const peer: Peer = { pc, pending: [], state: "connecting" };
      peers.current.set(id, peer);
      local.current?.getTracks().forEach((t) => pc.addTrack(t, local.current!));
      pc.onicecandidate = (e) => e.candidate && void send(id, { type: "ice", candidate: e.candidate.toJSON() });
      pc.ontrack = (e) => {
        const ms = e.streams[0] ?? new MediaStream([e.track]);
        setStreams((s) => ({ ...s, [id]: ms }));
      };
      pc.onconnectionstatechange = () => setStates((s) => ({ ...s, [id]: pc.connectionState }));
      // Keep each connection light: with several people, everybody sends a copy to everybody.
      pc.getSenders().forEach((snd) => {
        if (snd.track?.kind !== "video") return;
        const p = snd.getParameters();
        if (!p.encodings?.length) p.encodings = [{}];
        p.encodings[0].maxBitrate = 700_000;
        p.encodings[0].maxFramerate = 24;
        snd.setParameters(p).catch(() => {});
      });
      return peer;
    },
    [send],
  );

  const handleSignal = useCallback(
    async (s: Sig) => {
      let peer = peers.current.get(s.from);
      if (s.data.type === "offer") {
        peer?.pc.close();
        peer = makePeer(s.from);
        await peer.pc.setRemoteDescription({ type: "offer", sdp: s.data.sdp });
        for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        await send(s.from, { type: "answer", sdp: answer.sdp });
      } else if (s.data.type === "answer") {
        if (peer && peer.pc.signalingState === "have-local-offer") {
          await peer.pc.setRemoteDescription({ type: "answer", sdp: s.data.sdp });
          for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
        }
      } else if (s.data.type === "ice") {
        if (peer?.pc.remoteDescription) await peer.pc.addIceCandidate(s.data.candidate).catch(() => {});
        else peer?.pending.push(s.data.candidate);
      }
    },
    [makePeer, send],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const map = peers.current;
    (async () => {
      try {
        const m = await api<{ user: { id: string; displayName: string } }>("/me");
        meId.current = m.user.id;
        setMe({ id: m.user.id, name: m.user.displayName });
        local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: video ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } : false });
        setLocalStream(local.current);
        const r = await api<{ iceServers: RTCIceServer[]; participants: Part[]; startedAt: number }>("/group-calls", { body: { conversationId: convId, video } });
        ice.current = r.iceServers;
        startedAt.current = r.startedAt;
        myJoin.current = r.participants.find((p) => p.id === m.user.id)?.joinedAt ?? Date.now();
        timer = setInterval(async () => {
          if (closed.current) return;
          try {
            const st = await api<{ active: boolean; participants?: Part[]; signals?: Sig[] }>(`/group-calls/${convId}?after=${lastSig.current}`);
            if (!st.active) return;
            setParts(st.participants ?? []);
            const ids = new Set((st.participants ?? []).map((p) => p.id));
            for (const p of st.participants ?? []) {
              if (p.id === meId.current || map.has(p.id)) continue;
              // The newer person calls the older ones, so each pair only starts once.
              if (p.joinedAt < myJoin.current || (p.joinedAt === myJoin.current && p.id < meId.current)) {
                const peer = makePeer(p.id);
                const offer = await peer.pc.createOffer();
                await peer.pc.setLocalDescription(offer);
                await send(p.id, { type: "offer", sdp: offer.sdp });
              }
            }
            for (const [id, peer] of map) {
              if (!ids.has(id)) {
                peer.pc.close();
                map.delete(id);
                setStreams((s) => {
                  const n = { ...s };
                  delete n[id];
                  return n;
                });
              }
            }
            for (const s of st.signals ?? []) {
              if (s.n <= lastSig.current) continue;
              lastSig.current = s.n;
              await handleSignal(s);
            }
          } catch {
            /* transient */
          }
        }, 1000);
      } catch (e) {
        const msg = (e as Error).message;
        setErr(/Permission|NotAllowed|denied/i.test(msg) ? "Allow camera and microphone access to join the call." : msg);
      }
    })();
    return () => {
      closed.current = true;
      if (timer) clearInterval(timer);
      void api(`/group-calls/${convId}`, { method: "DELETE" }).catch(() => {});
      map.forEach((p) => p.pc.close());
      map.clear();
      local.current?.getTracks().forEach((t) => t.stop());
    };
  }, [convId, video, makePeer, handleSignal, send]);

  useEffect(() => {
    const t = setInterval(() => setSecs(startedAt.current ? Math.floor((Date.now() - startedAt.current) / 1000) : 0), 1000);
    return () => clearInterval(t);
  }, []);

  const others = parts.filter((p) => p.id !== me?.id);
  const cols = others.length <= 1 ? 1 : others.length <= 4 ? 2 : 3;
  const pip = () => {
    const v = document.querySelector<HTMLVideoElement>(".group-call video:not([muted])");
    const vids = [...document.querySelectorAll<HTMLVideoElement>(".group-call video")].filter((x) => x.videoWidth > 0);
    void (vids.find((x) => x !== v) ?? vids[0])?.requestPictureInPicture?.().catch(() => setErr("Picture-in-picture isn't available in this browser."));
  };

  return (
    <div className="group-call" role="dialog" aria-label={`Group call: ${title}`} style={{ position: "fixed", inset: 0, zIndex: 80, background: "#02021a", color: "#fff", display: "grid", gridTemplateRows: "auto 1fr auto", padding: 12, gap: 10 }}>
      <header style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <strong style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</strong>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
        <span className="chip-glass">{parts.length} in call</span>
      </header>
      {err ? (
        <p role="alert" style={{ alignSelf: "center", textAlign: "center" }}>{err}</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 10, minHeight: 0, alignContent: "center" }}>
          {others.length === 0 && <p className="text-muted" style={{ gridColumn: "1 / -1", textAlign: "center" }}>Waiting for others to join…</p>}
          {others.map((p) => (
            <Tile key={p.id} stream={streams[p.id] ?? null} name={p.name} state={states[p.id]} />
          ))}
          <Tile stream={localStream} name={me?.name ?? "You"} local muted={muted} />
        </div>
      )}
      <footer style={{ display: "flex", gap: 12, justifyContent: "center", paddingBottom: 6 }}>
        <button type="button" className="btn btn-secondary btn-icon" aria-label={muted ? "Unmute" : "Mute"} onClick={() => { local.current?.getAudioTracks().forEach((t) => (t.enabled = muted)); setMuted(!muted); }}>
          {muted ? <MicOff size={20} /> : <Mic size={20} />}
        </button>
        <button type="button" className="btn btn-secondary btn-icon" aria-label={camOff ? "Camera on" : "Camera off"} disabled={!video} onClick={() => { local.current?.getVideoTracks().forEach((t) => (t.enabled = camOff)); setCamOff(!camOff); }}>
          {camOff ? <VideoOff size={20} /> : <Video size={20} />}
        </button>
        <button type="button" className="btn btn-secondary btn-icon" aria-label="Picture in picture" onClick={pip}>
          <PictureInPicture2 size={20} />
        </button>
        <button type="button" className="btn btn-icon" aria-label="Leave call" onClick={onClose} style={{ background: "#e5162f", color: "#fff" }}>
          <PhoneOff size={20} />
        </button>
      </footer>
    </div>
  );
}
