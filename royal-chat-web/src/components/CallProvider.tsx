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
  const remote = useRef<MediaStream | null>(null);

  const teardown = useCallback(() => {
    pc.current?.close();
    pc.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    remote.current = null;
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
        local.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: c.video ? { facingMode: "user" } : false });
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
      };
      if (caller) {
        const offer = await conn.createOffer();
        await conn.setLocalDescription(offer);
        await sendSignal(c.id, { type: "offer", sdp: offer.sdp });
      }
    },
    [sendSignal, teardown],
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
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await api<Poll>("/calls");
      if (r.iceServers) ice.current = r.iceServers;
      setCall(r.call);
      const c = r.call;
      if (!c || c.state === "ended") {
        if (setupId.current) teardown();
        return;
      }
      if (setupId.current === c.id) {
        const { signals } = await api<{ signals: Signal[] }>(`/calls/${c.id}/signal?after=${lastSig.current}`);
        for (const s of signals) {
          lastSig.current = s.n;
          await handleSignal(c.id, s);
        }
      }
    } catch {
      /* transient */
    } finally {
      busy.current = false;
    }
  }, [handleSignal, teardown]);

  useLive((e) => e.type === "call" && void refresh());
  const live = !!call && call.state !== "ended";
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, live ? 1500 : 6000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [live, refresh]);

  // The call screen mounts after the streams exist, so attach them whenever it (re)renders.
  useEffect(() => {
    if (localEl.current && local.current && localEl.current.srcObject !== local.current) localEl.current.srcObject = local.current;
    if (remoteEl.current && remote.current && remoteEl.current.srcObject !== remote.current) remoteEl.current.srcObject = remote.current;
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
      try {
        const r = await api<{ id: string; iceServers: RTCIceServer[] }>("/calls", { body: { conversationId, video } });
        ice.current = r.iceServers;
        void setup({ id: r.id, video }, true);
        await refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [call, refresh, setup],
  );

  async function answer() {
    if (!call) return;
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
  const label = !call ? "" : call.state === "active" ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : call.incoming ? `Incoming ${call.video ? "video" : "voice"} call` : "Calling…";
  return (
    <Ctx.Provider value={value}>
      {children}
      {error && !live && (
        <div className="call-toast" role="alert" onClick={() => setError("")}>
          {error}
        </div>
      )}
      {live && call && (
        <div className="call-overlay" role="dialog" aria-label="Call">
          <video ref={remoteEl} className="call-remote" autoPlay playsInline />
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
