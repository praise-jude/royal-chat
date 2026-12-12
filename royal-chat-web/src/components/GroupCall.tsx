"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Circle, Link2, Maximize2, Mic, MicOff, MonitorUp, PhoneOff, PictureInPicture2, UserPlus, Video, VideoOff } from "lucide-react";
import PeoplePicker from "@/components/PeoplePicker";
import { adaptVideo, cushion } from "@/lib/rtc";
import { api } from "@/lib/api";

type Part = { id: string; name: string; joinedAt: number };
type Rec = { by: string; byName: string; ok: string[] };
type Sig = { n: number; from: string; data: { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: RTCIceCandidateInit } };
type Peer = { pc: RTCPeerConnection; pending: RTCIceCandidateInit[]; state: string; since: number; up: boolean };
type Recorder = { mr: MediaRecorder; ac: AudioContext; dest: MediaStreamAudioDestinationNode; worker: Worker; chunks: Blob[]; connected: Set<string> };

function Tile({ stream, name, local, state, muted, hidden, speaking, screen }: { stream: MediaStream | null; name: string; local?: boolean; state?: string; muted?: boolean; hidden?: boolean; speaking?: boolean; screen?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream;
      void ref.current.play().catch(() => {});
    }
  }, [stream]);
  const hasVideo = !!stream?.getVideoTracks().some((t) => t.readyState === "live" && t.enabled);
  return (
    <div style={{ position: "relative", borderRadius: 18, overflow: "hidden", background: "#0b0b22", minHeight: 140, outline: speaking ? "3px solid #3ddc84" : "3px solid transparent", outlineOffset: -3, display: hidden ? "none" : "grid", placeItems: "center" }}>
      <video ref={ref} autoPlay playsInline muted={local} style={{ width: "100%", height: "100%", objectFit: "cover", transform: local && !screen ? "scaleX(-1)" : undefined, opacity: hasVideo ? 1 : 0.15 }} />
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
  const gone = useRef(0); // polls in a row that said I am no longer in the call
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const startedAt = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const recorder = useRef<Recorder | null>(null);
  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState("");
  const [speaker, setSpeaker] = useState(""); // who is talking right now
  const screenTrack = useRef<MediaStreamTrack | null>(null);
  const levels = useRef(new Map<string, { an: AnalyserNode; id: string }>());
  const levelCtx = useRef<AudioContext | null>(null);

  const send = useCallback((to: string, data: unknown) => api(`/group-calls/${convId}/signal`, { body: { to, data } }).catch(() => {}), [convId]);

  const makePeer = useCallback(
    (id: string) => {
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      const peer: Peer = { pc, pending: [], state: "connecting", since: Date.now(), up: false };
      peers.current.set(id, peer);
      local.current?.getTracks().forEach((t) => pc.addTrack(t, local.current!));
      pc.onicecandidate = (e) => e.candidate && void send(id, { type: "ice", candidate: e.candidate.toJSON() });
      pc.ontrack = (e) => {
        const ms = e.streams[0] ?? new MediaStream([e.track]);
        cushion(pc);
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
            if (!st.active) {
              // The server dropped me (no connection for a while, or the computer slept): don't sit on a dead call.
              if (++gone.current === 3) {
                setErr("You were disconnected from the call.");
                setTimeout(() => close.current(), 2500);
              }
              return;
            }
            gone.current = 0;
            setParts(st.participants ?? []);
            setRec(st.rec ?? null);
            const ids = new Set((st.participants ?? []).map((p) => p.id));
            // A link that broke (or never came up) is thrown away, and built again just below by whoever started it.
            for (const [id, peer] of map) {
              const state = peer.pc.connectionState;
              if (state === "connected") {
                peer.up = true;
                peer.since = Date.now();
              } else if (state === "failed" || Date.now() - peer.since > (peer.up ? 8000 : 20000)) {
                const older = (st.participants ?? []).find((p) => p.id === id);
                if (older && (older.joinedAt < myJoin.current || (older.joinedAt === myJoin.current && id < meId.current))) {
                  peer.pc.close();
                  map.delete(id);
                }
              }
            }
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
      screenTrack.current?.stop();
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

  // Highlight whoever is speaking: listen to each incoming voice and pick the loudest.
  useEffect(() => {
    for (const [id, ms] of Object.entries(streams)) {
      const key = ms.id + id;
      if (levels.current.has(key) || !ms.getAudioTracks().length) continue;
      levelCtx.current ??= new AudioContext();
      const an = levelCtx.current.createAnalyser();
      an.fftSize = 512;
      levelCtx.current.createMediaStreamSource(new MediaStream(ms.getAudioTracks())).connect(an);
      levels.current.set(key, { an, id });
    }
  }, [streams]);
  useEffect(() => {
    const buf = new Uint8Array(512);
    const iv = setInterval(() => {
      let best = "";
      let top = 0.04;
      levels.current.forEach(({ an, id }) => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const l = Math.sqrt(sum / buf.length);
        if (l > top) {
          top = l;
          best = id;
        }
      });
      setSpeaker(best);
    }, 300);
    return () => {
      clearInterval(iv);
      void levelCtx.current?.close().catch(() => {});
      levelCtx.current = null;
    };
  }, []);

  // Everybody gets their own copy of my picture, so share the upload between them and ease off when the network struggles.
  useEffect(() => adaptVideo(() => [...peers.current.values()].map((p) => p.pc), (n) => Math.min(800_000, Math.floor(2_000_000 / n))), []);

  // Screen sharing: swap the picture everyone receives for my screen, and back to the camera when I stop.
  async function swapVideo(track: MediaStreamTrack) {
    for (const [, peer] of peers.current) await peer.pc.getSenders().find((x) => x.track?.kind === "video")?.replaceTrack(track).catch(() => {});
  }
  async function stopShare() {
    screenTrack.current?.stop();
    screenTrack.current = null;
    const cam = local.current?.getVideoTracks()[0];
    if (cam) await swapVideo(cam);
    setSharing(false);
    setLocalStream(local.current ? new MediaStream(local.current.getTracks()) : null);
  }
  async function toggleShare() {
    if (sharing) return void stopShare();
    try {
      const d = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = d.getVideoTracks()[0];
      screenTrack.current = track;
      track.onended = () => void stopShare();
      await swapVideo(track);
      setSharing(true);
      setLocalStream(new MediaStream([track]));
    } catch {
      /* the person closed the picker */
    }
  }
  async function shareLink() {
    const url = `${window.location.origin}/call/${convId}`;
    try {
      if (navigator.share) await navigator.share({ title: "Join my Royal Chat call", url });
      else {
        await navigator.clipboard.writeText(url);
        setNote("Call link copied. Send it to people with a Royal Chat account.");
        setTimeout(() => setNote(""), 4000);
      }
    } catch {
      /* cancelled */
    }
  }
  async function addPeople(ids: string[]) {
    setAdding(false);
    try {
      await api(`/group-calls/${convId}/invite`, { body: { userIds: ids } });
      setNote("Ringing them now…");
    } catch (e) {
      setNote((e as Error).message);
    }
    setTimeout(() => setNote(""), 4000);
  }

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
            <Tile key={p.id} stream={streams[p.id] ?? null} name={p.name} state={states[p.id]} speaking={speaker === p.id} hidden={mini && i > 0} />
          ))}
          <Tile stream={localStream} name={me?.name ?? "You"} local screen={sharing} muted={muted} hidden={mini && others.length > 0} />
        </div>
      )}
      {note && <p role="status" style={{ position: "absolute", bottom: 80, left: "50%", transform: "translateX(-50%)", margin: 0, padding: "8px 14px", borderRadius: 999, background: "rgba(10,10,40,.95)", whiteSpace: "nowrap", maxWidth: "92vw", overflow: "hidden", textOverflow: "ellipsis" }}>{note}</p>}
      {adding && <PeoplePicker title="Add people to this call" confirm="Ring them" max={5} exclude={parts.map((x) => x.id)} onPick={(ids) => void addPeople(ids)} onClose={() => setAdding(false)} />}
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
            <button type="button" className="btn btn-secondary btn-icon" aria-label="Add people" title="Add people" onClick={() => setAdding(true)}>
              <UserPlus size={20} />
            </button>
            <button type="button" className="btn btn-secondary btn-icon" aria-label="Share call link" title="Share call link" onClick={() => void shareLink()}>
              <Link2 size={20} />
            </button>
            {video && (
              <button type="button" className="btn btn-secondary btn-icon" aria-label={sharing ? "Stop sharing my screen" : "Share my screen"} aria-pressed={sharing} title="Share screen" onClick={() => void toggleShare()} style={sharing ? { background: "rgba(61,220,132,.35)" } : undefined}>
                <MonitorUp size={20} />
              </button>
            )}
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
