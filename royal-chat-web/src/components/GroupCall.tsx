"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Circle, Maximize2, Mic, MicOff, PhoneOff, PictureInPicture2, Video, VideoOff } from "lucide-react";
import { api } from "@/lib/api";

type Part = { id: string; name: string; joinedAt: number };
type Rec = { by: string; byName: string; ok: string[] };
type Sig = { n: number; from: string; data: { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: RTCIceCandidateInit } };
type Peer = { pc: RTCPeerConnection; pending: RTCIceCandidateInit[]; state: string };
type Recorder = { mr: MediaRecorder; ac: AudioContext; dest: MediaStreamAudioDestinationNode; worker: Worker; chunks: Blob[]; connected: Set<string> };

function Tile({ stream, name, local, state, muted, hidden }: { stream: MediaStream | null; name: string; local?: boolean; state?: string; muted?: boolean; hidden?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  const hasVideo = !!stream?.getVideoTracks().some((t) => t.readyState === "live" && t.enabled);
  return (
    <div style={{ position: "relative", borderRadius: 18, overflow: "hidden", background: "#0b0b22", minHeight: 140, display: hidden ? "none" : "grid", placeItems: "center" }}>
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

/** A group video or voice call: everyone is connected straight to everyone else (up to 6 people). It can shrink to a small window while you use the rest of the app, and be recorded when everyone agrees. */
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
  const [mini, setMini] = useState(false);
  const [rec, setRec] = useState<Rec | null>(null);
  const [recording, setRecording] = useState(false);
  const local = useRef<MediaStream | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const myJoin = useRef(0);
  const lastSig = useRef(0);
  const meId = useRef("");
  const closed = useRef(false);
  const startedAt = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const recorder = useRef<Recorder | null>(null);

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

  // ---- Recording: only after everyone in the call has agreed ----
  const saveRecording = useCallback(() => {
    const r = recorder.current;
    recorder.current = null;
    setRecording(false);
    if (!r) return;
    r.worker.terminate();
    if (r.mr.state !== "inactive") r.mr.stop();
    void r.ac.close().catch(() => {});
  }, []);
  const beginRecording = useCallback(() => {
    if (recorder.current || typeof MediaRecorder === "undefined" || !box.current) return;
    const W = 1280;
    const H = 720;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    const draw = () => {
      ctx.fillStyle = "#02021a";
      ctx.fillRect(0, 0, W, H);
      const vids = [...(box.current?.querySelectorAll("video") ?? [])].filter((v) => v.videoWidth > 0);
      const n = Math.max(1, vids.length);
      const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
      const rows = Math.ceil(n / cols);
      const G = 10;
      const w = (W - G * (cols + 1)) / cols;
      const h = (H - G * (rows + 1)) / rows;
      vids.forEach((v, i) => {
        const x = G + (i % cols) * (w + G);
        const y = G + Math.floor(i / cols) * (h + G);
        const sc = Math.max(w / v.videoWidth, h / v.videoHeight);
        const sw = w / sc;
        const sh = h / sc;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 18);
        ctx.clip();
        ctx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, x, y, w, h);
        ctx.restore();
      });
    };
    const worker = new Worker(URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),1000/30)"], { type: "text/javascript" })));
    worker.onmessage = draw;
    const ac = new AudioContext();
    void ac.resume().catch(() => {});
    const dest = ac.createMediaStreamDestination();
    const tracks = [...(video ? canvas.captureStream(30).getVideoTracks() : []), ...dest.stream.getAudioTracks()];
    const mime = video ? "video/webm;codecs=vp8,opus" : "audio/webm;codecs=opus";
    const mr = new MediaRecorder(new MediaStream(tracks), MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      if (!chunks.length) return;
      const url = URL.createObjectURL(new Blob(chunks, { type: video ? "video/webm" : "audio/webm" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `royal-group-call-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    };
    mr.start(2000);
    recorder.current = { mr, ac, dest, worker, chunks, connected: new Set() };
    setRecording(true);
  }, [video]);

  const everyoneAgreed = !!rec && parts.length > 0 && parts.every((p) => rec.ok.includes(p.id));
  const iRecord = !!rec && rec.by === me?.id;
  useEffect(() => {
    if (!iRecord) {
      if (recorder.current) saveRecording();
      return;
    }
    if (everyoneAgreed && !recorder.current) beginRecording();
    const r = recorder.current;
    if (r) {
      if (everyoneAgreed && r.mr.state === "paused") r.mr.resume();
      else if (!everyoneAgreed && r.mr.state === "recording") r.mr.pause(); // someone new joined and hasn't agreed yet
    }
  }, [iRecord, everyoneAgreed, beginRecording, saveRecording]);
  // Keep the recorded sound up to date as people join: mix my voice and every incoming voice.
  useEffect(() => {
    const r = recorder.current;
    if (!r) return;
    const all: [string, MediaStream | null][] = [["me", local.current], ...Object.entries(streams)];
    for (const [k, ms] of all) {
      const key = `${k}:${ms?.id}`;
      if (!ms || !ms.getAudioTracks().length || r.connected.has(key)) continue;
      r.connected.add(key);
      r.ac.createMediaStreamSource(new MediaStream(ms.getAudioTracks())).connect(r.dest);
    }
  }, [streams, localStream, recording]);

  async function recAction(action: "start" | "allow" | "decline" | "stop") {
    try {
      await api(`/group-calls/${convId}/record`, { body: { action } });
    } catch (e) {
      setErr((e as Error).message);
      setTimeout(() => setErr(""), 4000);
    }
  }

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
            const st = await api<{ active: boolean; participants?: Part[]; signals?: Sig[]; rec?: Rec | null }>(`/group-calls/${convId}?after=${lastSig.current}`);
            if (!st.active) return;
            setParts(st.participants ?? []);
            setRec(st.rec ?? null);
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
      saveRecording(); // leaving saves whatever was recorded so far
      void api(`/group-calls/${convId}`, { method: "DELETE" }).catch(() => {});
      map.forEach((p) => p.pc.close());
      map.clear();
      local.current?.getTracks().forEach((t) => t.stop());
    };
  }, [convId, video, makePeer, handleSignal, send, saveRecording]);

  useEffect(() => {
    const t = setInterval(() => setSecs(startedAt.current ? Math.floor((Date.now() - startedAt.current) / 1000) : 0), 1000);
    return () => clearInterval(t);
  }, []);

  const others = parts.filter((p) => p.id !== me?.id);
  const cols = others.length <= 1 ? 1 : others.length <= 4 ? 2 : 3;
  const pip = () => {
    const vids = [...document.querySelectorAll<HTMLVideoElement>(".group-call video")].filter((x) => x.videoWidth > 0 && !x.muted);
    void (vids[0] ?? document.querySelector<HTMLVideoElement>(".group-call video"))?.requestPictureInPicture?.().catch(() => setErr("Picture-in-picture isn't available in this browser."));
  };
  const needMyAnswer = !!rec && !!me && !rec.ok.includes(me.id) && rec.by !== me.id;

  const boxStyle: React.CSSProperties = mini
    ? { position: "fixed", right: 12, bottom: 12, width: 280, zIndex: 95, background: "#02021a", color: "#fff", borderRadius: 16, padding: 8, display: "grid", gap: 6, boxShadow: "0 10px 40px rgba(0,0,0,.6)" }
    : { position: "fixed", inset: 0, zIndex: 80, background: "#02021a", color: "#fff", display: "grid", gridTemplateRows: "auto 1fr auto", padding: 12, gap: 10 };

  return (
    <div ref={box} className="group-call" role="dialog" aria-label={`Group call: ${title}`} style={boxStyle}>
      {!mini && (
        <header style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <strong style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</strong>
          {rec && (
            <span className="chip-glass" role="status" style={{ color: "#ff3b4e" }}>
              {everyoneAgreed ? "● REC" : "Waiting for everyone to allow recording…"}
            </span>
          )}
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
          <span className="chip-glass">{parts.length} in call</span>
        </header>
      )}
      {needMyAnswer && (
        <div role="alertdialog" aria-label="Recording request" style={{ position: "absolute", top: mini ? -150 : "30%", left: "50%", transform: "translateX(-50%)", zIndex: 6, padding: 16, borderRadius: 18, background: "rgba(10,10,40,.97)", border: "1px solid rgba(255,255,255,.2)", display: "grid", gap: 10, width: "min(340px, 90vw)", textAlign: "center" }}>
          <strong>{rec!.byName} wants to record this call</strong>
          <small className="text-muted">The recording is saved on their device. If anyone says no, nothing is recorded. You can stop it any time.</small>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => void recAction("allow")}>Allow</button>
            <button type="button" className="btn btn-secondary" onClick={() => void recAction("decline")}>Decline</button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Leave call</button>
          </div>
        </div>
      )}
      {err ? (
        <p role="alert" style={{ alignSelf: "center", textAlign: "center", margin: 0 }}>{err}</p>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: mini ? "1fr" : `repeat(${cols}, minmax(0, 1fr))`, gap: 10, minHeight: 0, alignContent: "center" }}>
          {others.length === 0 && !mini && <p className="text-muted" style={{ gridColumn: "1 / -1", textAlign: "center" }}>Waiting for others to join…</p>}
          {others.map((p, i) => (
            <Tile key={p.id} stream={streams[p.id] ?? null} name={p.name} state={states[p.id]} hidden={mini && i > 0} />
          ))}
          <Tile stream={localStream} name={me?.name ?? "You"} local muted={muted} hidden={mini && others.length > 0} />
        </div>
      )}
      <footer style={{ display: "flex", gap: mini ? 6 : 12, justifyContent: "center", paddingBottom: mini ? 0 : 6, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-secondary btn-icon" aria-label={muted ? "Unmute" : "Mute"} onClick={() => { local.current?.getAudioTracks().forEach((t) => (t.enabled = muted)); setMuted(!muted); }}>
          {muted ? <MicOff size={20} /> : <Mic size={20} />}
        </button>
        {!mini && (
          <>
            <button type="button" className="btn btn-secondary btn-icon" aria-label={camOff ? "Camera on" : "Camera off"} disabled={!video} onClick={() => { local.current?.getVideoTracks().forEach((t) => (t.enabled = camOff)); setCamOff(!camOff); }}>
              {camOff ? <VideoOff size={20} /> : <Video size={20} />}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              aria-label={!rec ? "Record this call" : iRecord ? "Stop recording" : "Stop the recording"}
              aria-pressed={!!rec}
              title={!rec ? "Record (everyone must agree)" : "Stop recording"}
              onClick={() => void recAction(!rec ? "start" : "stop")}
              style={rec ? { background: "rgba(229,22,47,.35)" } : undefined}
            >
              <Circle size={20} fill={rec ? "#ff3b4e" : "none"} color={rec ? "#ff3b4e" : "currentColor"} />
            </button>
            <button type="button" className="btn btn-secondary btn-icon" aria-label="Picture in picture" onClick={pip}>
              <PictureInPicture2 size={20} />
            </button>
          </>
        )}
        <button type="button" className="btn btn-secondary btn-icon" aria-label={mini ? "Expand call" : "Minimize call"} onClick={() => setMini((m) => !m)}>
          {mini ? <Maximize2 size={20} /> : <ChevronDown size={20} />}
        </button>
        <button type="button" className="btn btn-icon" aria-label="Leave call" onClick={onClose} style={{ background: "#e5162f", color: "#fff" }}>
          <PhoneOff size={20} />
        </button>
      </footer>
    </div>
  );
}
