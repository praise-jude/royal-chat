"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";

type CallView = {
  id: string;
  conversationId: string;
  video: boolean;
  state: "ringing" | "active" | "ended";
  reason: string | null;
  incoming: boolean;
  peerName: string;
  answeredAt: number | null;
};
type Poll = { call: CallView | null; iceServers?: RTCIceServer[] };
type Signal = { n: number; data: { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: RTCIceCandidateInit } };

const Ctx = createContext<{ startCall: (conversationId: string, video: boolean) => Promise<void>; inCall: boolean } | null>(null);
export const useCall = () => useContext(Ctx);

/** One-to-one voice/video calls over WebRTC. Signaling goes through the server; media flows directly between the two browsers. */
export default function CallProvider({ children }: { children: ReactNode }) {
  const [call, setCall] = useState<CallView | null>(null);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [secs, setSecs] = useState(0);
  const pc = useRef<RTCPeerConnection | null>(null);
  const local = useRef<MediaStream | null>(null);
  const setupId = useRef<string | null>(null);
  const lastSig = useRef(0);
  const ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const localEl = useRef<HTMLVideoElement>(null);
  const remoteEl = useRef<HTMLVideoElement>(null);
  const busy = useRef(false);
  const again = useRef(false);
  const refreshRef = useRef<() => void>(() => {});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [mediaUp, setMediaUp] = useState(false);
  const audioCtx = useRef<AudioContext | null>(null);
  const [ringHint, setRingHint] = useState(false);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remote = useRef<MediaStream | null>(null);
  const remoteAudio = useRef<HTMLAudioElement>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);

  // Sound comes out of its own <audio> player, which stays mounted for the whole session. The browser only lets it
  // play after a tap, so we "prime" it with a silent clip when you tap Call or Answer, then hand it the real stream.
  const prime = useCallback(() => {
    const a = remoteAudio.current;
    if (a && !a.srcObject) {
      a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
      void a.play().catch(() => {});
    }
  }, []);
  const playRemote = useCallback(() => {
    const a = remoteAudio.current;
    if (!a || !remote.current) return;
    if (a.srcObject !== remote.current) {
      a.removeAttribute("src");
      a.srcObject = remote.current;
    }
    a.muted = false;
    a.volume = 1;
    a.play().then(() => setSoundBlocked(false)).catch(() => setSoundBlocked(true));
    void remoteEl.current?.play().catch(() => {});
  }, []);

  const teardown = useCallback(() => {
    pc.current?.close();
    pc.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    remote.current = null;
    if (remoteAudio.current) {
      remoteAudio.current.srcObject = null;
      remoteAudio.current.removeAttribute("src");
    }
    setSoundBlocked(false);
    setMediaUp(false);
    if (restartTimer.current) clearTimeout(restartTimer.current);
    setupId.current = null;
    lastSig.current = 0;
    pendingIce.current = [];
    setMuted(false);
    setCamOff(false);
  }, []);

  const sendSignal = useCallback((id: string, data: unknown) => api(`/calls/${id}/signal`, { body: { data } }).catch(() => {}), []);

  // Gets mic/camera and builds the peer connection for this call.
  const setup = useCallback(
    async (c: { id: string; video: boolean }, caller: boolean) => {
      setupId.current = c.id;
      try {
        local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: c.video ? { facingMode: "user" } : false });
      } catch {
        setError(c.video ? "Allow camera and microphone access to make video calls." : "Allow microphone access to make calls.");
        await api(`/calls/${c.id}`, { body: { action: caller ? "end" : "decline" } }).catch(() => {});
        teardown();
        return;
      }
      if (localEl.current) localEl.current.srcObject = local.current;
      const conn = new RTCPeerConnection({ iceServers: ice.current });
      pc.current = conn;
      local.current.getTracks().forEach((t) => conn.addTrack(t, local.current!));
      conn.onicecandidate = (e) => e.candidate && sendSignal(c.id, { type: "ice", candidate: e.candidate.toJSON() });
      conn.ontrack = (e) => {
        remote.current = e.streams[0];
        if (remoteEl.current) remoteEl.current.srcObject = e.streams[0];
        playRemote();
        setMediaUp(true);
      };
      // If the link drops (switching from Wi-Fi to mobile data, a weak signal), the caller quietly sets it up again.
      const retry = () => {
        if (!caller || conn.signalingState !== "stable") return;
        conn
          .createOffer({ iceRestart: true })
          .then(async (o) => {
            await conn.setLocalDescription(o);
            await sendSignal(c.id, { type: "offer", sdp: o.sdp });
          })
          .catch(() => {});
      };
      conn.oniceconnectionstatechange = () => {
        if (restartTimer.current) clearTimeout(restartTimer.current);
        if (conn.iceConnectionState === "failed") retry();
        else if (conn.iceConnectionState === "disconnected") restartTimer.current = setTimeout(retry, 3000);
      };
      if (caller) {
        const offer = await conn.createOffer();
        await conn.setLocalDescription(offer);
        await sendSignal(c.id, { type: "offer", sdp: offer.sdp });
      }
      // Anything that arrived while we were opening the camera is waiting on the server: fetch it now.
      refreshRef.current();
    },
    [sendSignal, teardown, playRemote],
  );

  const handleSignal = useCallback(
    async (id: string, s: Signal) => {
      const conn = pc.current;
      if (!conn) return;
      const d = s.data;
      if (d.type === "offer") {
        await conn.setRemoteDescription({ type: "offer", sdp: d.sdp });
        for (const c of pendingIce.current.splice(0)) await conn.addIceCandidate(c).catch(() => {});
        const answer = await conn.createAnswer();
        await conn.setLocalDescription(answer);
        await sendSignal(id, { type: "answer", sdp: answer.sdp });
      } else if (d.type === "answer") {
        if (conn.signalingState === "have-local-offer") await conn.setRemoteDescription({ type: "answer", sdp: d.sdp });
        for (const c of pendingIce.current.splice(0)) await conn.addIceCandidate(c).catch(() => {});
      } else if (d.type === "ice") {
        if (conn.remoteDescription) await conn.addIceCandidate(d.candidate).catch(() => {});
        else pendingIce.current.push(d.candidate);
      }
    },
    [sendSignal],
  );

  const refresh = useCallback(async () => {
    // If something arrives while we are already checking, check again right after instead of dropping it.
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      const sid = setupId.current;
      const [r, sg] = await Promise.all([api<Poll>("/calls"), sid ? api<{ signals: Signal[] }>(`/calls/${sid}/signal?after=${lastSig.current}`).catch(() => null) : Promise.resolve(null)]);
      if (r.iceServers) ice.current = r.iceServers;
      setCall(r.call);
      const c = r.call;
      if (!c || c.state === "ended") {
        if (setupId.current) teardown();
        return;
      }
      // Only apply setup messages once our connection exists, otherwise they would be lost.
      if (sg && sid === c.id && setupId.current === c.id && pc.current) {
        for (const s of sg.signals) {
          if (s.n <= lastSig.current) continue;
          lastSig.current = s.n;
          const id = c.id;
          queue.current = queue.current.then(() => handleSignal(id, s)).catch(() => {});
        }
        await queue.current;
      }
    } catch {
      /* transient */
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        refreshRef.current();
      }
    }
  }, [handleSignal, teardown]);

  // Browsers only allow sound after the person has tapped or typed on the page, so the first tap anywhere unlocks it.
  useEffect(() => {
    const unlock = () => {
      if (!audioCtx.current) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) audioCtx.current = new AC();
      }
      void audioCtx.current?.resume();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Ringtone: the person being called hears a ring (and the page title flashes / the phone vibrates); the caller hears a softer ringback.
  const isRinging = call?.state === "ringing";
  const isIncoming = !!call?.incoming;
  const peerLabel = call?.peerName ?? "";
  useEffect(() => {
    if (!isRinging) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const oldTitle = document.title;
    let flash: ReturnType<typeof setInterval> | undefined;
    let note: Notification | null = null;
    if (isIncoming) {
      flash = setInterval(() => (document.title = document.title.startsWith("📞") ? oldTitle : `📞 ${peerLabel} is calling…`), 800);
      if (document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          note = new Notification(`📞 ${peerLabel} is calling`, { body: "Open Royal Chat to answer", tag: "royal-call", requireInteraction: true });
        } catch {}
      }
    }
    const ring = () => {
      if (stop) return;
      const c = audioCtx.current;
      if (c && c.state === "running") {
        setRingHint(false);
        const vol = isIncoming ? 0.28 : 0.12;
        const t = c.currentTime + 0.02;
        for (const [start, end] of [[0, 0.45], [0.65, 1.1]]) {
          for (const f of [440, 480]) {
            const o = c.createOscillator();
            const g = c.createGain();
            o.type = "sine";
            o.frequency.value = f;
            g.gain.setValueAtTime(0, t + start);
            g.gain.linearRampToValueAtTime(vol, t + start + 0.03);
            g.gain.setValueAtTime(vol, t + end - 0.05);
            g.gain.linearRampToValueAtTime(0, t + end);
            o.connect(g).connect(c.destination);
            o.start(t + start);
            o.stop(t + end + 0.05);
          }
        }
      } else if (isIncoming) setRingHint(true);
      if (isIncoming) navigator.vibrate?.([450, 200, 450]);
      timer = setTimeout(ring, 3000);
    };
    ring();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
      if (flash) clearInterval(flash);
      document.title = oldTitle;
      note?.close();
      navigator.vibrate?.(0);
      setRingHint(false);
    };
  }, [isRinging, isIncoming, peerLabel]);

  useEffect(() => {
    refreshRef.current = () => void refresh();
  }, [refresh]);
  useLive((e) => {
    if (e.type !== "call") return;
    const sg = e.signal;
    // The next setup message arrived inside the push: apply it straight away (in order), no extra request.
    if (sg && setupId.current === sg.callId && pc.current && sg.n === lastSig.current + 1) {
      lastSig.current = sg.n;
      queue.current = queue.current.then(() => handleSignal(sg.callId, { n: sg.n, data: sg.data as Signal["data"] })).catch(() => {});
      return;
    }
    void refresh();
  });
  const live = !!call && call.state !== "ended";
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, live ? 600 : 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [live, refresh]);

  // The call screen mounts after the streams exist, so attach them whenever it (re)renders.
  useEffect(() => {
    if (localEl.current && local.current && localEl.current.srcObject !== local.current) localEl.current.srcObject = local.current;
    if (remoteEl.current && remote.current && remoteEl.current.srcObject !== remote.current) remoteEl.current.srcObject = remote.current;
    if (remote.current && remoteAudio.current && remoteAudio.current.srcObject !== remote.current) playRemote();
  });

  // Call timer.
  useEffect(() => {
    if (call?.state !== "active" || !call.answeredAt) return;
    const t = setInterval(() => setSecs(Math.round((Date.now() - call.answeredAt!) / 1000)), 1000);
    return () => clearInterval(t);
  }, [call?.state, call?.answeredAt]);

  const startCall = useCallback(
    async (conversationId: string, video: boolean) => {
      if (call && call.state !== "ended") return;
      setError("");
      prime();
      try {
        const r = await api<{ id: string; iceServers: RTCIceServer[] }>("/calls", { body: { conversationId, video } });
        ice.current = r.iceServers;
        void setup({ id: r.id, video }, true);
        await refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [call, refresh, setup, prime],
  );

  async function answer() {
    if (!call) return;
    prime();
    await api(`/calls/${call.id}`, { body: { action: "accept" } }).catch((e) => setError((e as Error).message));
    await setup(call, false);
    await refresh();
  }
  async function hangUp(action: "decline" | "end") {
    if (!call) return;
    await api(`/calls/${call.id}`, { body: { action } }).catch(() => {});
    teardown();
    await refresh();
  }
  function toggleMute() {
    local.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
    setMuted(!muted);
  }
  function toggleCam() {
    local.current?.getVideoTracks().forEach((t) => (t.enabled = camOff));
    setCamOff(!camOff);
  }

  const value = useMemo(() => ({ startCall, inCall: live }), [startCall, live]);
  const ringing = call?.state === "ringing";
  const label = !call ? "" : call.state === "active" ? (mediaUp ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : "Connecting…") : call.incoming ? `Incoming ${call.video ? "video" : "voice"} call` : "Calling…";
  return (
    <Ctx.Provider value={value}>
      {children}
      <audio ref={remoteAudio} autoPlay playsInline aria-hidden style={{ display: "none" }} />
      {error && !live && (
        <div className="call-toast" role="alert" onClick={() => setError("")}>
          {error}
        </div>
      )}
      {live && call && (
        <div className="call-overlay" role="dialog" aria-label="Call">
          <video ref={remoteEl} className="call-remote" autoPlay playsInline muted />
          {ringHint && ringing && call.incoming && <p className="call-err" style={{ position: "absolute", top: "20%" }}>🔔 Tap anywhere to hear the ring</p>}
          {soundBlocked && (
            <button type="button" className="btn btn-primary" style={{ position: "absolute", top: "26%", zIndex: 2 }} onClick={playRemote}>
              🔊 Tap to turn on sound
            </button>
          )}
          <div className="call-info">
            <strong>{call.peerName}</strong>
            <span>{label}</span>
            {error && <span className="call-err">{error}</span>}
          </div>
          {call.video && <video ref={localEl} className="call-local" autoPlay playsInline muted />}
          {!call.video && <video ref={localEl} hidden muted />}
          <div className="call-actions">
            {ringing && call.incoming ? (
              <>
                <button type="button" className="call-btn bad" aria-label="Decline" onClick={() => hangUp("decline")}>
                  <PhoneOff size={24} />
                </button>
                <button type="button" className="call-btn good" aria-label="Answer" onClick={answer}>
                  {call.video ? <Video size={24} /> : <Phone size={24} />}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="call-btn" aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>
                  {muted ? <MicOff size={22} /> : <Mic size={22} />}
                </button>
                {call.video && (
                  <button type="button" className="call-btn" aria-label={camOff ? "Turn camera on" : "Turn camera off"} onClick={toggleCam}>
                    {camOff ? <VideoOff size={22} /> : <Video size={22} />}
                  </button>
                )}
                <button type="button" className="call-btn bad" aria-label="End call" onClick={() => hangUp("end")}>
                  <PhoneOff size={24} />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
