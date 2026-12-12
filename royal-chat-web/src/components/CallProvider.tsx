"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Maximize2, Mic, MicOff, Phone, PhoneOff, Video, X } from "lucide-react";
import GroupCall from "@/components/GroupCall";
import { cushion, watchLink } from "@/lib/rtc";
import IncomingConference from "@/components/IncomingConference";
import PeoplePicker from "@/components/PeoplePicker";
import { CallPanel, CallToolbar, QualityBars, type CallPrefs, type Devices, type Quality } from "@/components/CallToolbar";
import { FxPipeline, NO_FX, fxActive, presetBackgrounds, type Fx } from "@/lib/videoFx";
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
  peerId?: string;
  answeredAt: number | null;
};
type Poll = { call: CallView | null; iceServers?: RTCIceServer[] };
type Signal = { n: number; data: { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: RTCIceCandidateInit } | { type: "rec-req" | "rec-ok" | "rec-no" | "rec-stop" } | { type: "upgrade"; room: string; title: string; video: boolean } };

const SIZE: Record<Quality, { w: number; h: number; f: number }> = { auto: { w: 960, h: 540, f: 30 }, hd: { w: 1920, h: 1080, f: 30 }, saver: { w: 480, h: 270, f: 15 } };
const BITRATE: Record<Quality, number> = { auto: 1_000_000, hd: 4_000_000, saver: 300_000 };
// Auto starts low and climbs while the line stays clean: starting high is what makes a mobile network freeze and skip.
const AUTO_START = 500_000;
const PIPE_W: Record<Quality, number> = { auto: 1280, hd: 1920, saver: 480 };
const DEFAULT_PREFS: CallPrefs = { fx: NO_FX, presetId: null, quality: "auto", mirror: true };

const Ctx = createContext<{ startCall: (conversationId: string, video: boolean) => Promise<void>; inCall: boolean; startGroupCall: (conversationId: string, title: string, video: boolean) => void; inGroupCall: boolean; startConference: (userIds: string[], video: boolean) => Promise<void> } | null>(null);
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
  const setupAt = useRef(0);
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
  const [remoteCam, setRemoteCam] = useState(false);
  const audioCtx = useRef<AudioContext | null>(null);
  const [ringHint, setRingHint] = useState(false);
  const linkStop = useRef<(() => void) | null>(null);
  const remote = useRef<MediaStream | null>(null);
  const remoteAudio = useRef<HTMLAudioElement>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [prefs, setPrefs] = useState<CallPrefs>(DEFAULT_PREFS);
  const prefsRef = useRef<CallPrefs>(DEFAULT_PREFS);
  const [panel, setPanel] = useState<"effects" | "settings" | null>(null);
  const [sharing, setSharing] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [adding, setAdding] = useState(false); // choosing people to add to this call
  const [mini, setMini] = useState(false); // minimized into a small floating window so you can keep using the app
  const [groupCall, setGroupCall] = useState<{ convId: string; title: string; video: boolean } | null>(null);
  // Recording needs the other person's permission. "mine" = I am recording (they agreed); "theirs" = they are recording me.
  const [rec, setRec] = useState<"off" | "asking" | "mine" | "theirs">("off");
  const [recPrompt, setRecPrompt] = useState(false);
  const recRef = useRef<{ mr: MediaRecorder; chunks: Blob[]; ac: AudioContext } | null>(null);
  const recCtl = useRef({ start: () => {}, stop: () => {} });
  const [swap, setSwap] = useState(false);
  const [netQ, setNetQ] = useState<"good" | "fair" | "poor" | null>(null);
  const [devices, setDevices] = useState<Devices>({ cams: [], mics: [], speakers: [], camId: "", micId: "", speakerId: "" });
  const [rLevel, setRLevel] = useState(0); // how loud the other person is right now (0 to 1)
  const [silentFor, setSilentFor] = useState(0);
  const meter = useRef<{ ac: AudioContext; iv: ReturnType<typeof setInterval> } | null>(null);
  const [canShare, setCanShare] = useState(false);
  const camTrack = useRef<MediaStreamTrack | null>(null);
  const fxPipe = useRef<FxPipeline | null>(null);
  const shareTrack = useRef<MediaStreamTrack | null>(null);
  const facing = useRef<"user" | "environment">("user");
  const overlayEl = useRef<HTMLDivElement>(null);
  const ctrl = useRef<{ afterSetup: () => void }>({ afterSetup: () => {} });
  const mutedRef = useRef(false);
  const camOffRef = useRef(false);
  const stats = useRef({ lost: 0, recv: 0 });
  const netBitrate = useRef(AUTO_START);
  useEffect(() => {
    mutedRef.current = muted;
    camOffRef.current = camOff;
  }, [muted, camOff]);

  // Remember how you like your video (quality, background, effects) between calls.
  useEffect(() => {
    const t = setTimeout(() => {
      setCanShare(typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia);
      try {
        const s = JSON.parse(localStorage.getItem("rc-call-prefs") ?? "null") as { bg?: Fx["bg"]; presetId?: string | null; touchUp?: boolean; light?: boolean; quality?: Quality; mirror?: boolean } | null;
        if (!s) return;
        const image = s.bg === "image" && s.presetId ? (presetBackgrounds().find((b) => b.id === s.presetId)?.url ?? null) : null;
        const p: CallPrefs = { fx: { bg: s.bg === "image" && !image ? "none" : (s.bg ?? "none"), image, touchUp: !!s.touchUp, light: !!s.light }, presetId: image ? (s.presetId ?? null) : null, quality: s.quality ?? "auto", mirror: s.mirror !== false };
        prefsRef.current = p;
        setPrefs(p);
      } catch {
        /* ignore bad saved settings */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const savePrefs = useCallback((p: CallPrefs) => {
    prefsRef.current = p;
    setPrefs(p);
    try {
      localStorage.setItem("rc-call-prefs", JSON.stringify({ bg: p.fx.bg, presetId: p.presetId, touchUp: p.fx.touchUp, light: p.fx.light, quality: p.quality, mirror: p.mirror }));
    } catch {
      /* private mode */
    }
  }, []);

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
    const saved = localStorage.getItem("rc-speaker");
    if (saved) void (a as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId?.(saved).catch(() => {});
    a.play().then(() => setSoundBlocked(false)).catch(() => setSoundBlocked(true));
    void remoteEl.current?.play().catch(() => {});
  }, []);

  const teardown = useCallback(() => {
    recCtl.current.stop();
    setRec("off");
    setRecPrompt(false);
    setMini(false);
    setAdding(false);
    if (meter.current) {
      clearInterval(meter.current.iv);
      void meter.current.ac.close().catch(() => {});
      meter.current = null;
    }
    setRLevel(0);
    setSilentFor(0);
    fxPipe.current?.stop();
    fxPipe.current = null;
    shareTrack.current?.stop();
    shareTrack.current = null;
    camTrack.current = null;
    setSharing(false);
    setPanel(null);
    setSwap(false);
    setNetQ(null);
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
    setRemoteCam(false);
    linkStop.current?.();
    linkStop.current = null;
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
      setupAt.current = Date.now();
      netBitrate.current = AUTO_START;
      stats.current = { lost: 0, recv: 0 };
      try {
        local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: c.video ? { facingMode: "user", width: { ideal: SIZE[prefsRef.current.quality].w }, height: { ideal: SIZE[prefsRef.current.quality].h }, frameRate: { ideal: SIZE[prefsRef.current.quality].f, max: SIZE[prefsRef.current.quality].f } } : false });
        camTrack.current = local.current.getVideoTracks()[0] ?? null;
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
        // A level meter on the other person's sound, so a quiet call can be told apart from a call where no sound arrives at all.
        if (e.track.kind === "audio" && !meter.current) {
          try {
            const ac = new AudioContext();
            const an = ac.createAnalyser();
            an.fftSize = 512;
            ac.createMediaStreamSource(new MediaStream([e.track])).connect(an);
            const buf = new Uint8Array(an.fftSize);
            let quiet = 0;
            const iv = setInterval(() => {
              an.getByteTimeDomainData(buf);
              let sum = 0;
              for (const v of buf) sum += ((v - 128) / 128) ** 2;
              const lvl = Math.min(1, Math.sqrt(sum / buf.length) * 4);
              setRLevel(lvl);
              quiet = lvl > 0.02 ? 0 : quiet + 1;
              setSilentFor(Math.floor(quiet / 5));
            }, 200);
            meter.current = { ac, iv };
          } catch {
            /* no meter, the call still works */
          }
        }
        // Use the stream the other device sent (sound and picture together). Only if a track arrives without one do we gather tracks ourselves.
        const ms = e.streams[0] ?? remote.current ?? new MediaStream();
        if (!ms.getTracks().includes(e.track)) ms.addTrack(e.track);
        remote.current = ms;
        if (remoteEl.current) remoteEl.current.srcObject = ms;
        if (e.track.kind === "video") {
          setRemoteCam(!e.track.muted);
          e.track.onunmute = () => setRemoteCam(true);
          e.track.onmute = () => setRemoteCam(false);
          e.track.onended = () => setRemoteCam(false);
        }
        cushion(conn);
        playRemote();
        setMediaUp(true);
      };
      ctrl.current.afterSetup();
      // If the link drops (switching from Wi-Fi to mobile data, a weak signal), the caller sets it up again, and keeps
      // trying until it works: the first try often happens while the network is still down.
      if (caller) {
        linkStop.current?.();
        linkStop.current = watchLink(
          () => pc.current,
          () => {
            if (!conn.remoteDescription && conn.signalingState === "have-local-offer") return; // still ringing
            if (conn.signalingState === "have-local-offer") return void sendSignal(c.id, { type: "offer", sdp: conn.localDescription!.sdp }); // the last offer never got an answer
            conn
              .createOffer({ iceRestart: true })
              .then(async (o) => {
                await conn.setLocalDescription(o);
                await sendSignal(c.id, { type: "offer", sdp: o.sdp });
              })
              .catch(() => {});
          },
        );
      }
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
      const d = s.data;
      // The other person added someone: this one-to-one call becomes a conference. Move over to it.
      if (d.type === "upgrade") return setGroupCall({ convId: d.room, title: d.title, video: d.video });
      if (d.type === "rec-req") return setRecPrompt(true);
      if (d.type === "rec-ok") return recCtl.current.start();
      if (d.type === "rec-no") {
        setRec("off");
        return setError("They didn't allow recording.");
      }
      if (d.type === "rec-stop") {
        recCtl.current.stop();
        setRecPrompt(false);
        return setRec("off");
      }
      const conn = pc.current;
      if (!conn) return;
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
  // Safety net for the hand-shake: if the other person's reply (the answer, or the offer when I'm the one answering) still hasn't been
  // applied a few seconds after setup, ask the server for the whole conversation again and apply what's missing. Without it, a single
  // missed message leaves one side hearing nothing.
  useEffect(() => {
    const t = setInterval(async () => {
      const conn = pc.current;
      const sid = setupId.current;
      if (!conn || !sid || Date.now() - setupAt.current < 3000) return;
      const needAnswer = conn.signalingState === "have-local-offer";
      const needOffer = !conn.remoteDescription && conn.signalingState === "stable";
      if (!needAnswer && !needOffer) return;
      const r = await api<{ signals: Signal[] }>(`/calls/${sid}/signal?after=0`).catch(() => null);
      for (const sg of r?.signals ?? []) {
        if ((needAnswer && sg.data.type === "answer") || (needOffer && sg.data.type === "offer")) queue.current = queue.current.then(() => handleSignal(sid, sg)).catch(() => {});
      }
    }, 2000);
    return () => clearInterval(t);
  }, [handleSignal]);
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
  // ---- Meet-style controls ----
  const videoSender = () => pc.current?.getTransceivers().find((t) => t.receiver.track.kind === "video")?.sender ?? null;
  const audioSender = () => pc.current?.getTransceivers().find((t) => t.receiver.track.kind === "audio")?.sender ?? null;
  const currentOut = () => shareTrack.current ?? fxPipe.current?.track ?? camTrack.current;

  function tuneSender(bitrate: number) {
    const s = videoSender();
    if (!s || !s.track) return;
    const p = s.getParameters() as RTCRtpSendParameters & { degradationPreference?: string };
    if (!p.encodings?.length) p.encodings = [{}];
    p.encodings[0].maxBitrate = bitrate;
    p.encodings[0].maxFramerate = prefsRef.current.quality === "saver" ? 15 : 30;
    p.degradationPreference = "maintain-framerate";
    s.setParameters(p).catch(() => {});
  }

  async function pushVideo() {
    const out = currentOut();
    const snd = videoSender();
    if (snd && out) await snd.replaceTrack(out).catch(() => {});
    if (localEl.current && local.current) localEl.current.srcObject = new MediaStream([...(out ? [out] : []), ...local.current.getAudioTracks()]);
    const q = prefsRef.current.quality;
    tuneSender(shareTrack.current ? 1_500_000 : q === "auto" ? netBitrate.current : BITRATE[q]);
  }

  function syncFx() {
    const f = prefsRef.current.fx;
    if (fxActive(f) && camTrack.current && !fxPipe.current) {
      fxPipe.current = new FxPipeline(camTrack.current, () => prefsRef.current.fx);
      fxPipe.current.setQualityWidth(PIPE_W[prefsRef.current.quality]);
    }
    if (!fxActive(f) && fxPipe.current) {
      fxPipe.current.stop();
      fxPipe.current = null;
    }
    void pushVideo();
  }

  async function listDevices() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        cams: all.filter((d) => d.kind === "videoinput").map((d) => ({ id: d.deviceId, label: d.label })),
        mics: all.filter((d) => d.kind === "audioinput").map((d) => ({ id: d.deviceId, label: d.label })),
        speakers: all.filter((d) => d.kind === "audiooutput").map((d) => ({ id: d.deviceId, label: d.label })),
        speakerId: (remoteAudio.current as (HTMLAudioElement & { sinkId?: string }) | null)?.sinkId ?? "",
        camId: camTrack.current?.getSettings().deviceId ?? "",
        micId: local.current?.getAudioTracks()[0]?.getSettings().deviceId ?? "",
      });
    } catch {
      /* not available */
    }
  }

  useEffect(() => {
    ctrl.current.afterSetup = () => {
      syncFx();
      void listDevices();
      const track = camTrack.current;
      if (track) void track.applyConstraints({ width: { ideal: SIZE[prefsRef.current.quality].w }, height: { ideal: SIZE[prefsRef.current.quality].h } }).catch(() => {});
    };
  });

  function changeFx(patch: Partial<Fx>, presetId?: string | null) {
    const p = prefsRef.current;
    savePrefs({ ...p, fx: { ...p.fx, ...patch }, presetId: presetId === undefined ? p.presetId : presetId });
    syncFx();
  }

  async function changeQuality(q: Quality) {
    savePrefs({ ...prefsRef.current, quality: q });
    const t = camTrack.current;
    if (t) await t.applyConstraints({ width: { ideal: SIZE[q].w }, height: { ideal: SIZE[q].h }, frameRate: { ideal: SIZE[q].f, max: SIZE[q].f } }).catch(() => {});
    fxPipe.current?.setQualityWidth(PIPE_W[q]);
    tuneSender(q === "auto" ? netBitrate.current : BITRATE[q]);
  }

  async function replaceCamera(constraints: MediaTrackConstraints) {
    try {
      const q = SIZE[prefsRef.current.quality];
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: q.w }, height: { ideal: q.h }, frameRate: { ideal: q.f, max: q.f }, ...constraints } });
      const nt = s.getVideoTracks()[0];
      const old = camTrack.current;
      if (local.current) {
        if (old) local.current.removeTrack(old);
        local.current.addTrack(nt);
      }
      old?.stop();
      camTrack.current = nt;
      nt.enabled = !camOffRef.current;
      fxPipe.current?.stop();
      fxPipe.current = null;
      syncFx();
      void listDevices();
    } catch {
      setError("Couldn't switch the camera.");
    }
  }
  const flipCamera = () => {
    facing.current = facing.current === "user" ? "environment" : "user";
    void replaceCamera({ facingMode: facing.current });
  };
  const pickCamera = (id: string) => void replaceCamera({ deviceId: { exact: id } });
  async function pickSpeaker(id: string) {
    try {
      await (remoteAudio.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null)?.setSinkId?.(id);
      localStorage.setItem("rc-speaker", id);
      void listDevices();
    } catch {
      setError("Couldn't switch to that speaker.");
    }
  }
  async function testSpeaker() {
    // a short two-note beep that plays through the speaker chosen above
    const n = 12000;
    const buf = new Int16Array(n);
    for (let i = 0; i < n; i++) buf[i] = Math.round(Math.sin((2 * Math.PI * (i < n / 2 ? 660 : 880) * i) / 22050) * 12000 * Math.min(1, (n - i) / 2000));
    const wav = new Uint8Array(44 + n * 2);
    const dv = new DataView(wav.buffer);
    const txt = (o: number, t: string) => [...t].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
    txt(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); txt(8, "WAVEfmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, 22050, true); dv.setUint32(28, 44100, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); txt(36, "data"); dv.setUint32(40, n * 2, true);
    buf.forEach((v, i) => dv.setInt16(44 + i * 2, v, true));
    const url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    const a = new Audio(url) as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    const sink = (remoteAudio.current as (HTMLAudioElement & { sinkId?: string }) | null)?.sinkId;
    if (sink) await a.setSinkId?.(sink).catch(() => {});
    a.play().catch(() => setError("Tap anywhere on the page, then test again. Your browser blocks sound until you do."));
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function pickMic(id: string) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const nt = s.getAudioTracks()[0];
      const old = local.current?.getAudioTracks()[0];
      if (local.current) {
        if (old) local.current.removeTrack(old);
        local.current.addTrack(nt);
      }
      old?.stop();
      nt.enabled = !mutedRef.current;
      await audioSender()?.replaceTrack(nt).catch(() => {});
      void listDevices();
    } catch {
      setError("Couldn't switch the microphone.");
    }
  }

  function stopShare() {
    shareTrack.current?.stop();
    shareTrack.current = null;
    setSharing(false);
    void pushVideo();
  }
  async function toggleShare() {
    if (shareTrack.current) return stopShare();
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
      const t = ds.getVideoTracks()[0];
      t.contentHint = "detail";
      t.onended = () => stopShare();
      shareTrack.current = t;
      setSharing(true);
      await pushVideo();
    } catch {
      /* the person closed the picker */
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void overlayEl.current?.requestFullscreen?.().catch(() => {});
  }
  useEffect(() => {
    const h = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  function customBackground(file: File) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement("canvas");
      const sc = Math.min(1, 960 / img.width);
      c.width = Math.round(img.width * sc);
      c.height = Math.round(img.height * sc);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      changeFx({ bg: "image", image: c.toDataURL("image/jpeg", 0.85) }, null);
    };
    img.src = url;
  }

  // Connection quality: look at round-trip time and lost packets every few seconds. In Auto mode the picture adapts.
  useEffect(() => {
    if (!mediaUp) return;
    // Set the starting limit at once, not only after the first measurement.
    if (!shareTrack.current) tuneSender(prefsRef.current.quality === "auto" ? netBitrate.current : BITRATE[prefsRef.current.quality]);
    const t = setInterval(async () => {
      const conn = pc.current;
      if (!conn) return;
      try {
        const rep = await conn.getStats();
        let rtt = 0;
        let lost = 0;
        let recv = 0;
        let sendLost = 0; // share of MY picture the other side didn't receive
        rep.forEach((r) => {
          if (r.type === "remote-inbound-rtp" && r.kind === "video") sendLost = r.fractionLost ?? 0;
          if (r.type === "candidate-pair" && r.state === "succeeded" && r.nominated && typeof r.currentRoundTripTime === "number") rtt = r.currentRoundTripTime;
          if (r.type === "inbound-rtp") {
            lost += r.packetsLost ?? 0;
            recv += r.packetsReceived ?? 0;
          }
        });
        const dl = lost - stats.current.lost;
        const dr = recv - stats.current.recv;
        stats.current = { lost, recv };
        const loss = dr + dl > 20 ? dl / (dr + dl) : 0;
        const level = rtt > 0.45 || loss > 0.08 ? "poor" : rtt > 0.22 || loss > 0.03 ? "fair" : "good";
        setNetQ(level);
        if (prefsRef.current.quality === "auto") {
          // Step down fast when the network struggles, climb back slowly, so the picture doesn't swing between sharp and frozen.
          // What I send is judged by what the other side received, not by how their picture reaches me.
          const next = sendLost > 0.06 || rtt > 0.5 ? netBitrate.current * 0.7 : sendLost < 0.02 && rtt < 0.35 ? netBitrate.current * 1.15 : netBitrate.current;
          netBitrate.current = Math.round(Math.max(150_000, Math.min(BITRATE.auto, next)));
          if (!shareTrack.current) tuneSender(netBitrate.current);
        }
      } catch {
        /* stats not ready */
      }
    }, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaUp]);

  function toggleMute() {
    local.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
    setMuted(!muted);
  }
  // ---- Recording with consent ----
  const startRec = () => {
    if (recRef.current || !call || typeof MediaRecorder === "undefined") return;
    const ac = new AudioContext();
    const dest = ac.createMediaStreamDestination();
    if (local.current?.getAudioTracks().length) ac.createMediaStreamSource(new MediaStream(local.current.getAudioTracks())).connect(dest);
    if (remote.current?.getAudioTracks().length) ac.createMediaStreamSource(new MediaStream(remote.current.getAudioTracks())).connect(dest);
    const tracks = [...(call.video ? (remote.current?.getVideoTracks() ?? []) : []), ...dest.stream.getAudioTracks()];
    const mime = call.video ? "video/webm;codecs=vp8,opus" : "audio/webm;codecs=opus";
    const mr = new MediaRecorder(new MediaStream(tracks), MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      void ac.close().catch(() => {});
      if (!chunks.length) return;
      const url = URL.createObjectURL(new Blob(chunks, { type: call.video ? "video/webm" : "audio/webm" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `royal-call-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    };
    mr.start(2000);
    recRef.current = { mr, chunks, ac };
    setRec("mine");
  };
  const stopRec = () => {
    const r = recRef.current;
    recRef.current = null;
    if (r && r.mr.state !== "inactive") r.mr.stop();
  };
  useEffect(() => {
    recCtl.current = { start: startRec, stop: stopRec };
  });
  function onRecord() {
    if (!call) return;
    if (rec === "off") {
      void sendSignal(call.id, { type: "rec-req" });
      setRec("asking");
      setError("");
    } else {
      // stop my recording, withdraw my request, or take back the permission I gave
      stopRec();
      void sendSignal(call.id, { type: "rec-stop" });
      setRec("off");
    }
  }
  function answerRec(ok: boolean) {
    if (!call) return;
    setRecPrompt(false);
    void sendSignal(call.id, { type: ok ? "rec-ok" : "rec-no" });
    setRec(ok ? "theirs" : "off");
  }
  const popOut = () => void remoteEl.current?.requestPictureInPicture?.().catch(() => setError("Pop-out isn't available in this browser."));

  // Add people to a one-to-one call: start a conference with the person I'm talking to plus the new ones, move both of us there.
  async function upgradeCall(ids: string[]) {
    setAdding(false);
    if (!call?.peerId) return;
    try {
      const r = await api<{ id: string; title: string }>("/group-calls", { body: { userIds: [call.peerId, ...ids], video: call.video } });
      await sendSignal(call.id, { type: "upgrade", room: r.id, title: r.title, video: call.video });
      const next = { convId: r.id, title: r.title, video: call.video };
      setTimeout(() => {
        void hangUp("end");
        setGroupCall(next);
      }, 1500);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function toggleCam() {
    autoAudio.current = false;
    local.current?.getVideoTracks().forEach((t) => (t.enabled = camOff));
    setCamOff(!camOff);
  }

  // Audio first: if the connection stays poor for a few seconds, pause my video so the voice stays clear, and bring it back once the network recovers.
  const autoAudio = useRef(false);
  const callVideo = call?.video;
  const callActive = call?.state === "active";
  useEffect(() => {
    if (!callVideo || !callActive) return;
    if (netQ === "poor") {
      const t = setTimeout(() => {
        if (camOffRef.current) return;
        local.current?.getVideoTracks().forEach((v) => (v.enabled = false));
        setCamOff(true);
        autoAudio.current = true;
        setError("Poor connection: video paused so you can keep talking. It comes back when the network improves.");
      }, 8000);
      return () => clearTimeout(t);
    }
    if (netQ === "good" && autoAudio.current) {
      const t = setTimeout(() => {
        if (!autoAudio.current) return;
        autoAudio.current = false;
        local.current?.getVideoTracks().forEach((v) => (v.enabled = true));
        setCamOff(false);
        setError("");
      }, 10000);
      return () => clearTimeout(t);
    }
  }, [netQ, callVideo, callActive]);

  const startGroupCall = useCallback((convId: string, title: string, video: boolean) => setGroupCall((g) => g ?? { convId, title, video }), []);
  // A conference with any people: ask the server to create it (their devices ring), then open the call screen.
  const startConference = useCallback(async (userIds: string[], video: boolean) => {
    setError("");
    try {
      const r = await api<{ id: string; title: string }>("/group-calls", { body: { userIds, video } });
      setGroupCall({ convId: r.id, title: r.title, video });
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  const value = useMemo(() => ({ startCall, inCall: live || !!groupCall, startGroupCall, inGroupCall: !!groupCall, startConference }), [startCall, live, groupCall, startGroupCall, startConference]);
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
      {groupCall && <GroupCall key={groupCall.convId} convId={groupCall.convId} title={groupCall.title} video={groupCall.video} onClose={() => setGroupCall(null)} />}
      {!live && !groupCall && <IncomingConference onAccept={(c) => setGroupCall({ convId: c.id, title: c.title, video: c.video })} />}
      {adding && call && (
        <PeoplePicker
          title="Add people to this call"
          confirm="Add and ring"
          max={4}
          exclude={call.peerId ? [call.peerId] : []}
          onClose={() => setAdding(false)}
          onPick={(ids) => void upgradeCall(ids)}
        />
      )}
      {live && call && (
        <div ref={overlayEl} className={`call-overlay ${call.video ? "meet" : ""} ${swap ? "swap" : ""} ${mini && !(ringing && call.incoming) ? "mini" : ""}`} role="dialog" aria-label="Call">
          <video ref={remoteEl} className="call-remote" autoPlay playsInline muted onClick={() => swap && setSwap(false)} />
          {call.video && call.state === "active" && !remoteCam && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none", color: "#fff", textAlign: "center", padding: 24 }}>
              <div>
                <div style={{ fontSize: 56 }}>📷</div>
                <strong>{call.peerName}&apos;s camera isn&apos;t sending video</strong>
                <p style={{ opacity: 0.75, margin: "6px 0 0" }}>They may have the camera off, be using an older app, or the app is in the background. You can still talk.</p>
              </div>
            </div>
          )}
          {ringHint && ringing && call.incoming && <p className="call-err" style={{ position: "absolute", top: "20%" }}>🔔 Tap anywhere to hear the ring</p>}
          {recPrompt && (
            <div role="alertdialog" aria-label="Recording request" style={{ position: "absolute", top: "30%", left: "50%", transform: "translateX(-50%)", zIndex: 6, padding: 16, borderRadius: 18, background: "rgba(10,10,40,.96)", display: "grid", gap: 10, maxWidth: 340, textAlign: "center" }}>
              <strong>{call.peerName} wants to record this call</strong>
              <small className="text-muted">The recording is saved on their device. You can stop it at any time.</small>
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <button type="button" className="btn btn-primary" onClick={() => answerRec(true)}>Allow</button>
                <button type="button" className="btn btn-secondary" onClick={() => answerRec(false)}>Decline</button>
              </div>
            </div>
          )}
          {soundBlocked && (
            <button type="button" className="btn btn-primary" style={{ position: "absolute", top: "26%", zIndex: 2 }} onClick={playRemote}>
              🔊 Tap to turn on sound
            </button>
          )}
          <div className="call-info">
            <strong>{call.peerName}</strong>
            <span>{label}</span>
            {call.state === "active" && mediaUp && <QualityBars level={netQ} />}
            {call.state === "active" && mediaUp && (
              <span className="chip-glass" title="How loud the other person is" aria-label="Incoming sound level">
                🔊
                <span aria-hidden style={{ display: "inline-flex", gap: 2, alignItems: "flex-end", height: 14, marginLeft: 6 }}>
                  {[0.15, 0.35, 0.55, 0.75].map((t) => (
                    <i key={t} style={{ width: 3, height: 4 + t * 10, borderRadius: 2, background: rLevel >= t ? "#3ddc84" : "rgba(255,255,255,.3)" }} />
                  ))}
                </span>
              </span>
            )}
            {call.state === "active" && mediaUp && silentFor >= 8 && <span className="call-err">No sound is arriving from them. Ask them to check their microphone. If the bars above move but you hear nothing, open Settings and pick your speaker.</span>}
            {rec === "mine" || rec === "theirs" ? <span className="chip-glass" style={{ color: "#ff3b4e" }} role="status">● REC {rec === "theirs" ? "(they are recording)" : "(you are recording)"}</span> : null}
            {error && <span className="call-err">{error}</span>}
          </div>
          {sharing && (
            <div className="meet-share-banner">
              You are sharing your screen
              <button type="button" className="btn btn-secondary" style={{ minHeight: 28, padding: "0 10px" }} onClick={stopShare}>
                Stop share
              </button>
            </div>
          )}
          {call.video && <video ref={localEl} className={`call-local ${prefs.mirror && !sharing ? "" : "nomirror"}`} autoPlay playsInline muted onClick={() => !swap && mediaUp && setSwap(true)} title="Tap to swap views" />}
          {!call.video && <video ref={localEl} hidden muted />}
          <div className="mini-bar">
            <button type="button" className="btn btn-secondary btn-icon" aria-label="Expand call" onClick={() => setMini(false)}><Maximize2 size={16} /></button>
            <button type="button" className="btn btn-secondary btn-icon" aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>{muted ? <MicOff size={16} /> : <Mic size={16} />}</button>
            <button type="button" className="btn btn-icon" aria-label="End call" onClick={() => hangUp("end")} style={{ background: "#e5162f", color: "#fff" }}><PhoneOff size={16} /></button>
          </div>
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
            ) : null}
          </div>
          {!(ringing && call.incoming) && (
            <>
              {panel && (
                <CallPanel kind={panel} prefs={prefs} devices={devices} video={call.video} onFx={changeFx} onQuality={changeQuality} onMirror={(m) => savePrefs({ ...prefsRef.current, mirror: m })} onCamera={pickCamera} onMic={pickMic} onSpeaker={pickSpeaker} onTest={testSpeaker} onClose={() => setPanel(null)} onCustomBg={customBackground} />
              )}
              <CallToolbar video={call.video} muted={muted} camOff={camOff} sharing={sharing} panel={panel} fullscreen={fullscreen} canFlip={devices.cams.length > 1} canShare={canShare} onMute={toggleMute} onCam={toggleCam} onShare={toggleShare} onFlip={flipCamera} onPanel={setPanel} onFullscreen={toggleFullscreen} onEnd={() => hangUp("end")} rec={rec} onRecord={onRecord} onPip={popOut} onMinimize={() => setMini(true)} onAdd={call.state === "active" ? () => setAdding(true) : undefined} />
            </>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}
