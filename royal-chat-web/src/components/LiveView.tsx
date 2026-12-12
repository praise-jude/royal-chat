"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronUp, Coins, Gift, Mic, MicOff, Radio, Send, Users, Video, VideoOff, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import GiftTray from "@/components/GiftTray";
import MemberProfile from "@/components/MemberProfile";
import VerifiedBadge from "@/components/VerifiedBadge";
import { api, type Wallet } from "@/lib/api";
import { adaptVideo, cushion, watchLink } from "@/lib/rtc";
import LiveSettingsPanel, { type HostSettings, type LivePrefs } from "@/components/LiveSettingsPanel";
import { DEFAULT_SFX, giftSfx, isAssetId, loadSfxPrefs, playAssetSound, playSfx, saveSfxPrefs, setSfxEnabled, sfxCat, type SfxPrefs } from "@/lib/sfx";
import { FxPipeline, NO_FX, NO_TUNE, fxActive, presetBackgrounds, type Fx } from "@/lib/videoFx";

type LiveItem = { id: string; title: string; host: { id: string; name: string; avatarV: number; verified: boolean }; viewers: number; startedAt: number; mine: boolean; description?: string; visibility?: "public" | "followers" | "private"; following?: boolean; friend?: boolean };
type Chat = { n: number; kind: "chat" | "gift" | "join" | "follow" | "sfx"; user: string; name: string; text: string; emoji?: string; qty?: number };
type Ice = { urls: string | string[]; username?: string; credential?: string }[];
type Sig = { n: number; from: string; data: { type: "offer" | "answer" | "g-offer" | "g-answer" | "gv-offer" | "gv-answer"; sdp: string; gid?: string } | { type: "gv-ice" | "gv-ice-v"; gid?: string; candidate: RTCIceCandidateInit } | { type: "ice" | "g-ice"; candidate: RTCIceCandidateInit } | { type: "bye" } | { type: "g-mute"; on: boolean } | { type: "g-rec-req" | "g-rec-ok" | "g-rec-no" } };
type State = { ended: boolean; kicked?: boolean; settings?: HostSettings; pinned?: string; outro?: string; guests?: { id: string; name: string }[]; recording?: boolean; visibility?: "public" | "followers" | "private"; description?: string; music?: { id: string; title: string; durationMs: number; startedAt: number; serverTime: number } | null; title?: string; host?: { id: string; name: string }; role?: "host" | "mod" | "viewer"; packEmojis?: string[]; packStickers?: { id: string; name: string }[]; viewers?: number; coins?: number; likes?: number; guest?: { id: string; name: string } | null; invite?: boolean; raised?: boolean; viewerList?: { id: string; name: string; raised: boolean; mod?: boolean; muted?: boolean }[]; top?: { id: string; name: string; coins: number }[]; chat?: Chat[]; iceServers?: Ice };

/** Live rooms: go live from your camera, or watch someone live. Video goes straight from the host to each viewer (up to 8 viewers). */
function Room({ id, host, onExit, onSwitch }: { id: string; host: boolean; onExit: (msg?: string) => void; onSwitch: (id: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const pendingIce = useRef(new Map<string, RTCIceCandidateInit[]>());
  const stream = useRef<MediaStream | null>(null);
  const ice = useRef<Ice>([{ urls: "stun:stun.l.google.com:19302" }]);
  const lastChat = useRef(0);
  const lastSig = useRef(0);
  const meId = useRef("");
  const hostId = useRef("");
  const [info, setInfo] = useState<State | null>(null);
  // How I like to watch (saved on my account) and my sound volumes (saved on this device)
  const DEFAULT_PREFS: LivePrefs = { liveSfx: true, liveMusic: true, liveEmojiAnim: true, liveGiftAnim: true, liveReduceMotion: false, liveHideChat: false, liveSaver: false };
  const [prefs, setPrefs] = useState<LivePrefs>(DEFAULT_PREFS);
  const [sfxPrefs, setSfxPrefs] = useState<SfxPrefs>(DEFAULT_SFX);
  const [setOpen, setSetOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(true);
  const prefsRef = useRef<LivePrefs>(DEFAULT_PREFS);
  const sfxRef = useRef<SfxPrefs>(DEFAULT_SFX);
  const firstPoll = useRef(true);
  const [chat, setChat] = useState<Chat[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [gifts, setGifts] = useState(false);
  const [floats, setFloats] = useState<{ k: number; emoji: string; who: string }[]>([]);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [connected, setConnected] = useState(host);
  const [profile, setProfile] = useState<string | null>(null);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [coins, setCoins] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [hearts, setHearts] = useState<{ k: number; x: number; e: string }[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const heartKey = useRef(0);
  const likeQueue = useRef(0);
  const likesShown = useRef<number | null>(null);
  const mySent = useRef(0);
  const [others, setOthers] = useState<LiveItem[]>([]);
  const touchY = useRef<number | null>(null);
  const chatBox = useRef<HTMLDivElement>(null);
  const ending = useRef(false);
  const polling = useRef(false);
  const outStream = useRef<MediaStream | null>(null);
  const mixer = useRef<{ timer: { terminate: () => void }; ac: AudioContext; dest: MediaStreamAudioDestinationNode } | null>(null);
  const guestMs = useRef(new Map<string, MediaStream>());
  const guestIds = useRef(new Set<string>());
  const tiles = useRef(new Map<string, HTMLVideoElement>());
  const compStarting = useRef<Promise<void> | null>(null);
  const recPending = useRef(new Set<string>());
  const camStream = useRef<MediaStream | null>(null);
  const stageAudio = useRef<HTMLAudioElement | null>(null);
  const stageSince = useRef(0);
  const [onStage, setOnStage] = useState(false);
  const guestGain = useRef(new Map<string, GainNode>());
  const guestAn = useRef(new Map<string, AnalyserNode>()); // how loud each guest is right now
  const [guestLevels, setGuestLevels] = useState<Record<string, number>>({});
  const guestEls = useRef(new Map<string, HTMLAudioElement>()); // Chrome only feeds a remote voice into the audio mixer while the stream is also attached to a media element
  // Recording the live (host only, saved on the host's own device). A guest on stage must agree first.
  const liveRec = useRef<{ mr: MediaRecorder; chunks: Blob[] } | null>(null);
  const rebindRec = useRef<() => void>(() => {});
  const [recording, setRecording] = useState(false);
  // Picture effects for the host: blur or a background picture behind me, touch up, low-light boost (all on this device).
  const fxPipe = useRef<FxPipeline | null>(null);
  const fxRef = useRef<Fx>(NO_FX);
  const hostVideo = useRef<MediaStreamTrack | null>(null);
  const compHostEl = useRef<HTMLVideoElement | null>(null);
  const [fx, setFx] = useState<Fx>(NO_FX);
  const [fxOpen, setFxOpen] = useState(false);
  const [assetBgs, setAssetBgs] = useState<{ id: string; name: string }[]>([]);
  const [camWait, setCamWait] = useState(false); // the camera is taking suspiciously long to start
  // A phone host can't merge pictures, so it relays each guest separately: I ask for each guest's picture and show them as small tiles.
  const [gvStreams, setGvStreams] = useState<Record<string, MediaStream>>({});
  const gvRef = useRef<Record<string, MediaStream>>({});
  const gvPending = useRef(new Map<string, RTCIceCandidateInit[]>());
  const [friendsToInvite, setFriendsToInvite] = useState<{ id: string; displayName: string }[]>([]);
  const [presets, setPresets] = useState<{ id: string; name: string; url: string }[]>([]);
  // Background music: one mixer carries my voice and the song to everybody watching.
  const eng = useRef<{ ac: AudioContext; dest: MediaStreamAudioDestinationNode; gain: GainNode; duck: GainNode; iv: ReturnType<typeof setInterval>; el: HTMLAudioElement | null; src: MediaElementAudioSourceNode | null } | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  // Viewers: when a phone host picks music for the live, play it here in step (a web host mixes it into the video instead).
  const synced = useRef<{ key: string; el: HTMLAudioElement } | null>(null);
  const syncSkew = useRef(0);
  const [musicTitle, setMusicTitle] = useState("");
  const [musicVol, setMusicVol] = useState(0.35);
  const [songs, setSongs] = useState<{ id: string; title: string; artist: string }[]>([]);
  const guestMutedRef = useRef(new Set<string>());
  const hostMuted = useRef(false);
  const selfMutedRef = useRef(false);
  const [selfMuted, setSelfMuted] = useState(false);
  const [mutedGuests, setMutedGuests] = useState<string[]>([]);

  const sendSig = useCallback((to: string | null, data: unknown) => api(`/lives/${id}/signal`, { body: { to, data } }).catch(() => {}), [id]);

  // Smooth video: cap each viewer's bitrate by how many are watching (the host uploads one copy per viewer), keep the frame rate steady.
  const tune = useCallback((pc: RTCPeerConnection, viewers: number) => {
    const bitrate = Math.max(450_000, Math.min(2_500_000, Math.floor(5_000_000 / Math.max(1, viewers))));
    pc.getSenders().forEach((snd) => {
      if (snd.track?.kind !== "video") return;
      const p = snd.getParameters() as RTCRtpSendParameters & { degradationPreference?: string };
      if (!p.encodings?.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = bitrate;
      p.encodings[0].maxFramerate = 30;
      p.degradationPreference = "maintain-framerate";
      snd.setParameters(p).catch(() => {});
    });
  }, []);

  // Swap what every viewer receives (the host's camera, or the split screen with a guest).
  const swapTracks = useCallback((v?: MediaStreamTrack, a?: MediaStreamTrack) => {
    pcs.current.forEach((pc, key) => {
      if (key.startsWith("guest:")) return;
      pc.getSenders().forEach((snd) => {
        if (snd.track?.kind === "video" && v) void snd.replaceTrack(v);
        if (snd.track?.kind === "audio" && a) void snd.replaceTrack(a);
      });
    });
    rebindRec.current(); // what viewers see just changed: continue the recording with the new picture and sound
  }, []);

  // Host: draw my camera and every guest (up to 3) in a grid of rounded tiles on a canvas, mix all voices, and send that to everybody.
  const startComposite = useCallback(
    async (gs: MediaStream, gid: string) => {
      if (!stream.current) return;
      if (compStarting.current) await compStarting.current;
      const mk = async (ms: MediaStream) => {
        const v = document.createElement("video");
        v.srcObject = ms;
        v.muted = true;
        v.playsInline = true;
        await v.play().catch(() => {});
        return v;
      };
      const connectAudio = (ac: AudioContext, dest: MediaStreamAudioDestinationNode) => {
        if (!gs.getAudioTracks().length || guestGain.current.has(gid)) return;
        // Without this, Chrome hands the mixer silence for a voice that arrives over the internet (a known quirk), so nobody would hear the guest.
        const hold = new Audio();
        hold.srcObject = new MediaStream(gs.getAudioTracks());
        hold.muted = true;
        void hold.play().catch(() => {});
        guestEls.current.set(gid, hold);
        const gain = ac.createGain(); // the host can silence any guest here, which everyone watching hears
        gain.gain.value = guestMutedRef.current.has(gid) ? 0 : 1;
        guestGain.current.set(gid, gain);
        const srcNode = ac.createMediaStreamSource(new MediaStream(gs.getAudioTracks()));
        const an = ac.createAnalyser();
        an.fftSize = 512;
        srcNode.connect(an);
        guestAn.current.set(gid, an);
        srcNode.connect(gain).connect(dest);
        gain.connect(ac.destination); // and I hear my guest myself (the picture I see is muted so my own voice doesn't echo back)
      };
      if (mixer.current) {
        // The picture is already running: add this guest as another tile.
        tiles.current.set(gid, await mk(new MediaStream(gs.getVideoTracks())));
        connectAudio(mixer.current.ac, mixer.current.dest);
        return;
      }
      let done: () => void = () => {};
      compStarting.current = new Promise<void>((r) => (done = r));
      const hv = await mk(new MediaStream([hostVideo.current ?? stream.current.getVideoTracks()[0]]));
      compHostEl.current = hv;
      tiles.current.set(gid, await mk(new MediaStream(gs.getVideoTracks())));
      const W = 1280;
      const H = 720;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;
      const PAD = 10;
      const GAP = 14;
      const cover = (v: HTMLVideoElement, x: number, y: number, w: number, h: number) => {
        const vw = v.videoWidth || 640;
        const vh = v.videoHeight || 480;
        const sc = Math.max(w / vw, h / vh);
        const sw = w / sc;
        const sh = h / sc;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 26);
        ctx.clip();
        ctx.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, x, y, w, h);
        ctx.restore();
      };
      const draw = () => {
        ctx.fillStyle = "#02021a";
        ctx.fillRect(0, 0, W, H);
        const vids = [hv, ...tiles.current.values()];
        const n = vids.length;
        if (n <= 3) {
          // one row: two people get a pill line between them, three share the width
          const w = (W - PAD * 2 - GAP * (n - 1)) / n;
          vids.forEach((v, i) => cover(v, PAD + i * (w + GAP), PAD, w, H - PAD * 2));
          if (n === 2) {
            ctx.fillStyle = "rgba(255,255,255,.85)";
            ctx.beginPath();
            ctx.roundRect(W / 2 - 2, H / 2 - 40, 4, 80, 2);
            ctx.fill();
          }
        } else {
          const w = (W - PAD * 2 - GAP) / 2;
          const h = (H - PAD * 2 - GAP) / 2;
          vids.slice(0, 4).forEach((v, i) => cover(v, PAD + (i % 2) * (w + GAP), PAD + Math.floor(i / 2) * (h + GAP), w, h));
        }
      };
      // A worker keeps the clock ticking at a steady 30 frames a second even when this tab is in the background (normal timers get slowed to 1 a second there).
      const worker = new Worker(URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),1000/30)"], { type: "text/javascript" })));
      worker.onmessage = draw;
      const timer = { terminate: () => worker.terminate() };
      const ac = eng.current?.ac ?? new AudioContext(); // reuse the music mixer when it is running, so the song keeps playing
      void ac.resume().catch(() => {});
      const dest = eng.current?.dest ?? ac.createMediaStreamDestination();
      if (!eng.current && stream.current.getAudioTracks().length) ac.createMediaStreamSource(new MediaStream(stream.current.getAudioTracks())).connect(dest);
      connectAudio(ac, dest);
      const vt = canvas.captureStream(30).getVideoTracks()[0];
      vt.contentHint = "motion";
      const composed = new MediaStream([vt, ...dest.stream.getAudioTracks()]);
      mixer.current = { timer, ac, dest };
      outStream.current = composed;
      swapTracks(vt, composed.getAudioTracks()[0]);
      if (video.current) {
        video.current.srcObject = new MediaStream([vt]);
        video.current.muted = true;
        void video.current.play().catch(() => {});
      }
      done();
      compStarting.current = null;
    },
    [swapTracks],
  );

  /** One guest left (or was removed): take their tile and sound out of the picture. */
  const dropGuest = useCallback((gid: string) => {
    pcs.current.get(`guest:${gid}`)?.close();
    pcs.current.delete(`guest:${gid}`);
    guestMs.current.delete(gid);
    tiles.current.delete(gid);
    guestGain.current.get(gid)?.disconnect();
    guestGain.current.delete(gid);
    guestAn.current.delete(gid);
    const hold = guestEls.current.get(gid);
    if (hold) hold.srcObject = null;
    guestEls.current.delete(gid);
    guestMutedRef.current.delete(gid);
    setMutedGuests((m) => m.filter((x) => x !== gid));
  }, []);

  const stopComposite = useCallback(() => {
    for (const gid of [...guestMs.current.keys(), ...tiles.current.keys()]) dropGuest(gid);
    for (const key of [...pcs.current.keys()]) if (key.startsWith("guest:")) {
      pcs.current.get(key)?.close();
      pcs.current.delete(key);
    }
    if (!mixer.current) return;
    mixer.current.timer.terminate();
    guestGain.current.clear();
    guestMutedRef.current.clear();
    setMutedGuests([]);
    if (!eng.current) void mixer.current.ac.close().catch(() => {});
    mixer.current = null;
    outStream.current = null;
    const s = stream.current;
    if (s) {
      const a = eng.current ? eng.current.dest.stream.getAudioTracks()[0] : s.getAudioTracks()[0];
      const vt0 = hostVideo.current ?? s.getVideoTracks()[0];
      if (eng.current || hostVideo.current) outStream.current = new MediaStream([vt0, a]);
      swapTracks(vt0, a);
      if (video.current) {
        video.current.srcObject = s;
        video.current.muted = true;
        void video.current.play().catch(() => {});
      }
    }
  }, [swapTracks, dropGuest]);

  const ensureEngine = useCallback(() => {
    if (eng.current) return eng.current;
    const ac = new AudioContext();
    void ac.resume().catch(() => {});
    const dest = ac.createMediaStreamDestination();
    const mic = stream.current?.getAudioTracks().length ? ac.createMediaStreamSource(new MediaStream(stream.current.getAudioTracks())) : null;
    mic?.connect(dest);
    const gain = ac.createGain();
    gain.gain.value = musicVol;
    gain.connect(dest);
    // Music ducking: when I speak, the music steps back so people can hear me, then comes back up.
    const duck = ac.createGain();
    duck.connect(gain);
    let iv: ReturnType<typeof setInterval> = 0 as unknown as ReturnType<typeof setInterval>;
    if (mic) {
      const an = ac.createAnalyser();
      an.fftSize = 512;
      mic.connect(an);
      const buf = new Uint8Array(an.fftSize);
      iv = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        duck.gain.setTargetAtTime(Math.sqrt(sum / buf.length) > 0.035 ? 0.3 : 1, ac.currentTime, 0.2);
      }, 120);
    }
    const mon = ac.createGain(); // so I can hear the song too (headphones avoid an echo)
    mon.gain.value = 0.6;
    gain.connect(mon).connect(ac.destination);
    eng.current = { ac, dest, gain, duck, iv, el: null, src: null };
    if (!mixer.current) {
      const a = dest.stream.getAudioTracks()[0];
      outStream.current = new MediaStream([...(hostVideo.current ? [hostVideo.current] : (stream.current?.getVideoTracks() ?? [])), a]);
      swapTracks(undefined, a);
    }
    return eng.current;
  }, [musicVol, swapTracks]);
  const stopMusic = useCallback(() => {
    const e = eng.current;
    if (!e) return;
    e.el?.pause();
    e.src?.disconnect();
    e.el = null;
    e.src = null;
    setMusicTitle("");
  }, []);
  const startMusic = useCallback(
    (t: { id: string; title: string }) => {
      const e = ensureEngine();
      stopMusic();
      const el = new Audio();
      el.crossOrigin = "anonymous";
      el.src = `/api/music/${t.id}/stream`;
      el.loop = true;
      const src = e.ac.createMediaElementSource(el);
      src.connect(e.duck);
      void e.ac.resume().catch(() => {});
      el.play().catch(() => setToast("Couldn't play that song."));
      e.el = el;
      e.src = src;
      setMusicTitle(t.title);
    },
    [ensureEngine, stopMusic],
  );

  const applyFx = useCallback(
    (next: Partial<Fx>, presetOnly = false) => {
      void presetOnly;
      const f: Fx = { ...fxRef.current, ...next };
      fxRef.current = f;
      setFx(f);
      const cam = stream.current?.getVideoTracks()[0];
      if (!cam) return;
      if (fxActive(f) && !fxPipe.current) {
        fxPipe.current = new FxPipeline(cam, () => fxRef.current);
        fxPipe.current.setQualityWidth(1280);
      }
      if (!fxActive(f) && fxPipe.current) {
        fxPipe.current.stop();
        fxPipe.current = null;
      }
      const vt = fxPipe.current ? fxPipe.current.track : cam;
      hostVideo.current = fxPipe.current ? vt : null;
      if (mixer.current) {
        if (compHostEl.current) {
          compHostEl.current.srcObject = new MediaStream([vt]);
          void compHostEl.current.play().catch(() => {});
        }
        return;
      }
      const a = eng.current ? eng.current.dest.stream.getAudioTracks()[0] : stream.current?.getAudioTracks()[0];
      outStream.current = fxPipe.current || eng.current ? new MediaStream([vt, ...(a ? [a] : [])]) : null;
      swapTracks(vt, undefined);
      if (video.current) {
        video.current.srcObject = new MediaStream([vt]);
        video.current.muted = true;
        void video.current.play().catch(() => {});
      }
    },
    [swapTracks],
  );

  const isPrivateHost = host && info?.visibility === "private";
  useEffect(() => {
    if (!isPrivateHost) return;
    api<{ friends: { id: string; displayName: string }[] }>("/friends")
      .then((r) => setFriendsToInvite(r.friends))
      .catch(() => {});
  }, [isPrivateHost]);
  const connectGv = useCallback(
    async (gid: string) => {
      pcs.current.get(`gv:${gid}`)?.close();
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      pcs.current.set(`gv:${gid}`, pc);
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.ontrack = (e) => {
        const ms = e.streams[0] ?? new MediaStream([e.track]);
        gvRef.current = { ...gvRef.current, [gid]: ms };
        setGvStreams(gvRef.current);
      };
      pc.onicecandidate = (e) => e.candidate && sendSig(null, { type: "gv-ice-v", gid, candidate: e.candidate.toJSON() });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSig(null, { type: "gv-offer", gid, sdp: offer.sdp });
    },
    [sendSig],
  );
  const guestsKey = (info?.guests ?? []).map((g) => g.id).join(",");
  useEffect(() => {
    if (host) return;
    const ids = guestsKey ? guestsKey.split(",") : [];
    for (const k of Object.keys(gvRef.current)) {
      if (onStage || !ids.includes(k)) {
        pcs.current.get(`gv:${k}`)?.close();
        pcs.current.delete(`gv:${k}`);
        const n = { ...gvRef.current };
        delete n[k];
        gvRef.current = n;
        setGvStreams(n);
      }
    }
    if (onStage || !ids.length) return;
    const tries: Record<string, number> = {};
    const attempt = (gid: string) => {
      if (gvRef.current[gid] || (tries[gid] = (tries[gid] ?? 0) + 1) > 6) return;
      void connectGv(gid);
    };
    ids.forEach(attempt);
    const t = setInterval(() => ids.forEach(attempt), 4000);
    return () => clearInterval(t);
  }, [host, guestsKey, onStage, connectGv]);
  const syncedMusic = prefs.liveMusic ? (info?.music ?? null) : null;
  useEffect(() => {
    if (host) return;
    const m = syncedMusic;
    if (!m) {
      synced.current?.el.pause();
      synced.current = null;
      return;
    }
    const key = `${m.id}:${m.startedAt}`;
    if (synced.current?.key === key) return;
    synced.current?.el.pause();
    const el = new Audio(`/api/music/${m.id}/stream`);
    el.loop = true;
    el.volume = 0.7;
    const at = ((Date.now() + syncSkew.current - m.startedAt) % m.durationMs) / 1000;
    el.addEventListener("loadedmetadata", () => {
      el.currentTime = at;
      void el.play().catch(() => {});
    }, { once: true });
    synced.current = { key, el };
  }, [host, syncedMusic]);
  useEffect(() => () => synced.current?.el.pause(), []);

  const saveRec = useCallback((r: { mr: MediaRecorder; chunks: Blob[] }) => {
    if (r.mr.state !== "inactive") r.mr.stop();
  }, []);
  const beginRec = useCallback(() => {
    const src = outStream.current ?? stream.current;
    if (!src || typeof MediaRecorder === "undefined") return false;
    const mime = "video/webm;codecs=vp8,opus";
    const mr = new MediaRecorder(src, MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = () => {
      if (!chunks.length) return;
      const url = URL.createObjectURL(new Blob(chunks, { type: "video/webm" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `royal-live-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    };
    mr.start(2000);
    liveRec.current = { mr, chunks };
    return true;
  }, []);
  useEffect(() => {
    rebindRec.current = () => {
      if (!liveRec.current) return;
      saveRec(liveRec.current);
      liveRec.current = null;
      setTimeout(() => beginRec(), 250);
    };
  }, [saveRec, beginRec]);
  const startLiveRec = useCallback(() => {
    if (!window.confirm("Record this live?\n\nEveryone watching will see a REC badge. The file is saved on this device when you stop. Only record if the people on screen know and agree.")) return;
    if (!beginRec()) return setToast("Recording isn't available in this browser.");
    setRecording(true);
    void api(`/lives/${id}`, { body: { action: "recording", on: true } }).catch(() => {});
  }, [beginRec, id]);
  const stopLiveRec = useCallback(() => {
    if (liveRec.current) saveRec(liveRec.current);
    liveRec.current = null;
    setRecording(false);
    void api(`/lives/${id}`, { body: { action: "recording", on: false } }).catch(() => {});
  }, [saveRec, id]);
  const askRec = useCallback(() => {
    // With a guest on stage they must say yes first.
    if (guestIds.current.size) {
      recPending.current = new Set(guestIds.current);
      for (const gid of guestIds.current) void sendSig(gid, { type: "g-rec-req" });
      setToast("Asking your guests for permission to record…");
    } else startLiveRec();
  }, [sendSig, startLiveRec]);

  // Viewer on stage: stop sending my camera.
  const leaveStageLocal = useCallback(() => {
    pcs.current.get("gpc")?.close();
    pcs.current.delete("gpc");
    camStream.current?.getTracks().forEach((t) => t.stop());
    camStream.current = null;
    if (stageAudio.current) stageAudio.current.srcObject = null;
    stageSince.current = 0;
    hostMuted.current = false;
    selfMutedRef.current = false;
    setSelfMuted(false);
    setOnStage(false);
    if (video.current) video.current.muted = false;
  }, []);

  // Viewer: accepted the host's invitation, so send my camera and voice to the host (who puts us side by side).
  const goOnStage = useCallback(async () => {
    try {
      await api(`/lives/${id}`, { body: { action: "accept" } });
      const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }, audio: { echoCancellation: true, noiseSuppression: true } });
      camStream.current = cam;
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      pcs.current.set("gpc", pc);
      cam.getTracks().forEach((t) => pc.addTrack(t, cam));
      pc.ontrack = (e) => {
        if (e.track.kind !== "audio") return;
        stageAudio.current ??= new Audio();
        stageAudio.current.srcObject = e.streams[0] ?? new MediaStream([e.track]);
        void stageAudio.current.play().catch(() => {});
      };
      pc.onicecandidate = (e) => e.candidate && sendSig(null, { type: "g-ice", candidate: e.candidate.toJSON() });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSig(null, { type: "g-offer", sdp: offer.sdp });
      stageSince.current = Date.now();
      setOnStage(true);
      if (video.current) video.current.muted = true; // the video I receive contains my own voice: don't echo it
    } catch (e) {
      setToast(/Permission|NotAllowed|denied/i.test((e as Error).message) ? "Allow camera and microphone to join the stage." : (e as Error).message);
      leaveStageLocal();
      void api(`/lives/${id}`, { body: { action: "unstage" } }).catch(() => {});
    }
  }, [id, sendSig, leaveStageLocal]);

  // host: answer a viewer's offer with our camera
  const hostHandle = useCallback(
    async (s: Sig) => {
      const v = s.from;
      // A viewer who was invited on stage sends their camera to me.
      if (s.data.type === "g-rec-ok" && guestIds.current.has(v)) {
        recPending.current.delete(v);
        if (recPending.current.size === 0) startLiveRec();
        return;
      }
      if (s.data.type === "g-rec-no" && guestIds.current.has(v)) {
        recPending.current.clear();
        setToast("A guest didn't agree to be recorded, so recording did not start.");
        return;
      }
      if (s.data.type === "g-offer" && guestIds.current.has(v)) {
        pcs.current.get(`guest:${v}`)?.close();
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        pcs.current.set(`guest:${v}`, pc);
        stream.current?.getAudioTracks().forEach((t) => pc.addTrack(t, stream.current!)); // the guest hears me directly
        pc.ontrack = (e) => {
          const ms = e.streams[0] ?? new MediaStream([e.track]);
          guestMs.current.set(v, ms);
          if (ms.getVideoTracks().length && ms.getAudioTracks().length) void startComposite(ms, v);
          else setTimeout(() => guestMs.current.get(v) && !tiles.current.has(v) && void startComposite(guestMs.current.get(v)!, v), 1500);
        };
        pc.onicecandidate = (e) => e.candidate && sendSig(v, { type: "g-ice", candidate: e.candidate.toJSON() });
        await pc.setRemoteDescription({ type: "offer", sdp: s.data.sdp });
        for (const c of pendingIce.current.get(`guest:${v}`)?.splice(0) ?? []) await pc.addIceCandidate(c).catch(() => {});
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSig(v, { type: "g-answer", sdp: answer.sdp });
        return;
      }
      if (s.data.type === "g-ice") {
        const pc = pcs.current.get(`guest:${v}`);
        if (pc?.remoteDescription) await pc.addIceCandidate(s.data.candidate).catch(() => {});
        else pendingIce.current.set(`guest:${v}`, [...(pendingIce.current.get(`guest:${v}`) ?? []), s.data.candidate]);
        return;
      }
      if (s.data.type === "offer") {
        pcs.current.get(v)?.close();
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        pcs.current.set(v, pc);
        const out = outStream.current ?? stream.current;
        out?.getTracks().forEach((t) => pc.addTrack(t, out));
        pc.onicecandidate = (e) => e.candidate && sendSig(v, { type: "ice", candidate: e.candidate.toJSON() });
        await pc.setRemoteDescription({ type: "offer", sdp: s.data.sdp });
        for (const c of pendingIce.current.get(v)?.splice(0) ?? []) await pc.addIceCandidate(c).catch(() => {});
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        tune(pc, Math.max(1, pcs.current.size));
        await sendSig(v, { type: "answer", sdp: answer.sdp });
      } else if (s.data.type === "ice") {
        const pc = pcs.current.get(v);
        if (pc?.remoteDescription) await pc.addIceCandidate(s.data.candidate).catch(() => {});
        else pendingIce.current.set(v, [...(pendingIce.current.get(v) ?? []), s.data.candidate]);
      }
    },
    [sendSig, startComposite, tune, startLiveRec],
  );

  // viewer: connect to the host's camera
  const connectViewer = useCallback(async () => {
    pcs.current.get("host")?.close();
    setConnected(false);
    const pc = new RTCPeerConnection({ iceServers: ice.current });
    pcs.current.set("host", pc);
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });
    pc.ontrack = (e) => {
      if (video.current && e.streams[0]) {
        video.current.srcObject = e.streams[0];
        void video.current.play().catch(() => {});
        cushion(pc, 400); // a live can afford a little more delay than a call, for steadier playback
        setConnected(true);
      }
    };
    pc.onicecandidate = (e) => e.candidate && sendSig(null, { type: "ice", candidate: e.candidate.toJSON() });
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await sendSig(null, { type: "offer", sdp: offer.sdp });
  }, [sendSig]);

  const viewerHandle = useCallback(async (s: Sig) => {
    if (s.data.type === "gv-answer" || s.data.type === "gv-ice") {
      const gid = s.data.gid ?? "";
      const gpc = pcs.current.get(`gv:${gid}`);
      if (!gpc) return;
      if (s.data.type === "gv-answer") {
        if (gpc.signalingState === "have-local-offer") await gpc.setRemoteDescription({ type: "answer", sdp: s.data.sdp });
        for (const c of gvPending.current.get(gid)?.splice(0) ?? []) await gpc.addIceCandidate(c).catch(() => {});
      } else if (s.data.type === "gv-ice") {
        const cand = s.data.candidate;
        if (gpc.remoteDescription) await gpc.addIceCandidate(cand).catch(() => {});
        else gvPending.current.set(gid, [...(gvPending.current.get(gid) ?? []), cand]);
      }
      return;
    }
    if (s.data.type === "g-rec-req") {
      const ok = window.confirm("The host wants to record this live, including you on stage. Allow it?");
      void sendSig(null, { type: ok ? "g-rec-ok" : "g-rec-no" });
      return;
    }
    if (s.data.type === "g-mute") {
      const on = s.data.on;
      hostMuted.current = on;
      selfMutedRef.current = on;
      setSelfMuted(on);
      camStream.current?.getAudioTracks().forEach((t) => (t.enabled = !on && !selfMutedRef.current));
      setToast(on ? "The host muted you 🔇" : "The host unmuted you 🎤");
      return;
    }
    const gpc = pcs.current.get("gpc");
    if (gpc && s.data.type === "g-answer") {
      if (gpc.signalingState === "have-local-offer") await gpc.setRemoteDescription({ type: "answer", sdp: s.data.sdp });
      for (const c of pendingIce.current.get("gpc")?.splice(0) ?? []) await gpc.addIceCandidate(c).catch(() => {});
      return;
    }
    if (gpc && s.data.type === "g-ice") {
      if (gpc.remoteDescription) await gpc.addIceCandidate(s.data.candidate).catch(() => {});
      else pendingIce.current.set("gpc", [...(pendingIce.current.get("gpc") ?? []), s.data.candidate]);
      return;
    }
    const pc = pcs.current.get("host");
    if (!pc) return;
    if (s.data.type === "answer") {
      if (pc.signalingState === "have-local-offer") await pc.setRemoteDescription({ type: "answer", sdp: s.data.sdp });
      for (const c of pendingIce.current.get("host")?.splice(0) ?? []) await pc.addIceCandidate(c).catch(() => {});
    } else if (s.data.type === "ice") {
      if (pc.remoteDescription) await pc.addIceCandidate(s.data.candidate).catch(() => {});
      else pendingIce.current.set("host", [...(pendingIce.current.get("host") ?? []), s.data.candidate]);
    }
  }, [sendSig]);

  // The host eases each viewer's picture down when that line struggles, and back up when it clears.
  useEffect(() => {
    if (!host) return;
    return adaptVideo(
      () => [...pcs.current.entries()].filter(([k]) => !k.startsWith("guest:")).map(([, p]) => p),
      (n) => Math.max(450_000, Math.min(2_500_000, Math.floor(5_000_000 / Math.max(1, n)))),
    );
  }, [host]);

  // A viewer whose picture stops (network blip, the host changed network) reconnects without pressing anything.
  useEffect(() => {
    if (host) return;
    return watchLink(
      () => pcs.current.get("host"),
      () => void connectViewer(),
    );
  }, [host, connectViewer]);

  // start camera (host) or join (viewer)
  useEffect(() => {
    let dead = false;
    const peers = pcs.current;
    (async () => {
      try {
        const me = await api<{ user: { id: string } }>("/me");
        meId.current = me.user.id;
        if (host) {
          const waitTimer = setTimeout(() => !stream.current && setCamWait(true), 6000);
          let s: MediaStream;
          try {
            s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } }, audio: { echoCancellation: true, noiseSuppression: true } });
          } catch (e1) {
            // Some cameras refuse HD or a front-camera hint: try the plainest request before giving up.
            if (!/Overconstrained|Constraint/i.test(`${(e1 as Error).name} ${(e1 as Error).message}`)) throw e1;
            s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          } finally {
            clearTimeout(waitTimer);
          }
          setCamWait(false);
          s.getVideoTracks().forEach((t) => (t.contentHint = "motion"));
          if (dead) return s.getTracks().forEach((t) => t.stop());
          stream.current = s;
          if (video.current) {
            video.current.srcObject = s;
            video.current.muted = true;
            void video.current.play().catch(() => {});
          }
        } else {
          await api(`/lives/${id}`, { body: { action: "join" } });
        }
        const first = await api<State>(`/lives/${id}`);
        if (first.iceServers) ice.current = first.iceServers;
        hostId.current = first.host?.id ?? "";
        if (!host && !dead) await connectViewer();
      } catch (e) {
        const m = (e as Error).message;
        const nm = `${(e as Error).name} ${m}`;
        if (!dead)
          setErr(
            host && /Permission|NotAllowed|denied/i.test(nm)
              ? "Allow camera and microphone access to go live."
              : host && /NotReadable|TrackStart|in use|Could not start/i.test(nm)
                ? "Your camera is being used by another app or browser tab (Zoom, Meet, another Royal Chat tab…). Close it, then refresh this page and go live again."
                : host && /NotFound|DevicesNotFound/i.test(nm)
                  ? "No camera or microphone was found. Plug one in, then refresh and go live again."
                  : m,
          );
      }
    })();
    return () => {
      dead = true;
      if (liveRec.current && liveRec.current.mr.state !== "inactive") liveRec.current.mr.stop();
      liveRec.current = null;
      stopComposite();
      fxPipe.current?.stop();
      fxPipe.current = null;
      eng.current?.el?.pause();
      if (eng.current) clearInterval(eng.current.iv);
      void eng.current?.ac.close().catch(() => {});
      eng.current = null;
      camStream.current?.getTracks().forEach((t) => t.stop());
      stream.current?.getTracks().forEach((t) => t.stop());
      peers.forEach((p) => p.close());
      peers.clear();
      if (!host && !ending.current) void api(`/lives/${id}`, { body: { action: "leave" } }).catch(() => {});
    };
  }, [id, host, connectViewer, stopComposite]);

  // poll room state + hand-shake messages
  useEffect(() => {
    const t = setInterval(async () => {
      // On a slow connection a check can take longer than a second: never run two at once (they would repeat chat lines and setup messages).
      if (polling.current) return;
      polling.current = true;
      try {
        const st = await api<State>(`/lives/${id}?after=${lastChat.current}`);
        if (st.ended) return onExit(host ? "Your live has ended." : st.kicked ? "The host removed you from this live." : st.outro ? `${st.outro}` : "This live has ended.");
        if (st.music) syncSkew.current = st.music.serverTime - Date.now();
        setInfo((old) => ({ ...(old ?? {}), ...st, chat: undefined }));
        const gl = st.guests ?? (st.guest ? [st.guest] : []);
        guestIds.current = new Set(gl.map((x) => x.id));
        if (host) {
          for (const gid of [...tiles.current.keys(), ...guestMs.current.keys()]) if (!guestIds.current.has(gid)) dropGuest(gid);
          if (gl.length === 0 && (mixer.current || [...pcs.current.keys()].some((k) => k.startsWith("guest:")))) stopComposite();
        }
        if (!host && stageSince.current && Date.now() - stageSince.current > 4000 && !gl.some((x) => x.id === meId.current)) leaveStageLocal();
        if (st.chat?.length) {
          lastChat.current = st.chat[st.chat.length - 1].n;
          setChat((c) => {
            const seen = new Set(c.map((x) => x.n));
            return [...c, ...st.chat!.filter((x) => !seen.has(x.n))].slice(-150);
          });
          // Sound effects for what just happened (never for the history we get when joining).
          if (!firstPoll.current && prefsRef.current.liveSfx) {
            const say = (id: string, soft = 1) => (isAssetId(id) ? playAssetSound(id, sfxRef.current.master * 0.8 * soft) : playSfx(id, sfxRef.current.master * sfxRef.current[sfxCat(id)] * soft));
            for (const c of st.chat) {
              if (c.kind === "sfx" && c.user !== meId.current) say(c.text);
              else if (c.kind === "gift") say(giftSfx(c.text.toLowerCase()));
              else if (c.kind === "follow" && host) say("follower");
            }
          }
          firstPoll.current = false;
          const reacts = st.chat.filter((c) => c.kind === "chat" && c.user !== meId.current && (/^(?:\p{Extended_Pictographic}\uFE0F?){1,3}$/u.test(c.text.trim()) || /^:s:[0-9a-f-]{36}$/.test(c.text.trim())));;
          if (reacts.length) reacts.slice(-4).forEach((r) => spawnHearts(1, r.text.trim().startsWith(":s:") ? r.text.trim() : r.text.trim().slice(0, 8)));
          const gs = st.chat.filter((c) => c.kind === "gift");
          if (gs.length && prefsRef.current.liveGiftAnim && !prefsRef.current.liveSaver) setFloats((f) => [...f, ...gs.map((g) => ({ k: g.n, emoji: g.emoji ?? "🎁", who: g.name }))]);
        }
        const { signals } = await api<{ signals: Sig[] }>(`/lives/${id}/signal?after=${lastSig.current}`);
        for (const s of signals) {
          if (s.n <= lastSig.current) continue;
          lastSig.current = s.n;
          if (host) await hostHandle(s);
          else await viewerHandle(s);
        }
      } catch {
        /* transient */
      } finally {
        polling.current = false;
      }
    }, 1000);
    return () => clearInterval(t);
  }, [id, host, hostHandle, viewerHandle, onExit, stopComposite, leaveStageLocal]);

  const viewerCount = info?.viewers;
  useEffect(() => {
    if (!host || viewerCount === undefined) return;
    pcs.current.forEach((pc, key) => !key.startsWith("guest:") && tune(pc, Math.max(1, viewerCount)));
  }, [host, viewerCount, tune]);

  // Viewers: do I follow the host already, and how many coins do I have?
  const hostUserId = info?.host?.id;
  useEffect(() => {
    if (host || !hostUserId) return;
    api<{ iFollow: boolean }>(`/users/${hostUserId}/profile`).then((r) => setFollowing(r.iFollow)).catch(() => {});
    api<Wallet>("/wallet").then((w) => setCoins(w.coins)).catch(() => {});
  }, [host, hostUserId]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  // Other people who are live right now (so you can hop to them, like a live feed).
  useEffect(() => {
    const load = () => api<{ lives: LiveItem[] }>("/lives").then((r) => setOthers(r.lives.filter((l) => l.id !== id))).catch(() => {});
    const first = setTimeout(load, 0);
    const iv = setInterval(load, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
    };
  }, [id]);
  const hop = useCallback(
    (dir: 1 | -1) => {
      if (host || !others.length) return;
      const next = dir === 1 ? others[0] : others[others.length - 1];
      onSwitch(next.id);
    },
    [host, others, onSwitch],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowDown") hop(1);
      if (e.key === "ArrowUp") hop(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [hop]);

  async function toggleFollow() {
    if (!hostUserId) return;
    try {
      await api(`/follow/${hostUserId}`, following ? { method: "DELETE" } : { method: "PUT", body: { liveId: id } });
      setFollowing(!following);
      setToast(following ? "Unfollowed" : `You're following ${info?.host?.name.split(" ")[0] ?? "them"} 🎉`);
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  useEffect(() => {
    if (!host) return;
    const buf = new Uint8Array(512);
    const iv = setInterval(() => {
      const next: Record<string, number> = {};
      guestAn.current.forEach((an, gid) => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        next[gid] = Math.min(1, Math.sqrt(sum / buf.length) * 4);
      });
      setGuestLevels((old) => (Object.keys(next).length === 0 && Object.keys(old).length === 0 ? old : next));
    }, 250);
    return () => clearInterval(iv);
  }, [host]);

  // Send everything I hear in this live to the speaker I picked (when the browser can).
  const applySpeaker = useCallback((id: string) => {
    type Sink = { setSinkId?: (id: string) => Promise<void> };
    const to = (x: unknown) => void (x as Sink | null | undefined)?.setSinkId?.(id).catch(() => {});
    to(video.current);
    to(stageAudio.current);
    to(synced.current?.el);
    to(eng.current?.ac);
    to(mixer.current?.ac);
  }, []);
  useEffect(() => {
    const id = localStorage.getItem("rc-speaker");
    if (!id) return;
    const t = setInterval(() => applySpeaker(id), 4000);
    return () => clearInterval(t);
  }, [applySpeaker]);

  // load my saved preferences once, and keep them saved
  useEffect(() => {
    const sp = loadSfxPrefs();
    sfxRef.current = sp;
    const t0 = setTimeout(() => setSfxPrefs(sp), 0);
    api<{ user: { settings?: Partial<LivePrefs> } }>("/me")
      .then((r) => {
        const st = r.user.settings ?? {};
        const next = { ...DEFAULT_PREFS };
        for (const k of Object.keys(DEFAULT_PREFS) as (keyof LivePrefs)[]) if (typeof st[k] === "boolean") next[k] = st[k] as boolean;
        setPrefs(next);
        prefsRef.current = next;
        setSfxEnabled(next.liveSfx);
      })
      .catch(() => {});
    return () => clearTimeout(t0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const savePrefs = (patch: Partial<LivePrefs>) => {
    const n = { ...prefs, ...patch };
    setPrefs(n);
    prefsRef.current = n;
    setSfxEnabled(n.liveSfx);
    void api("/me", { method: "PATCH", body: { settings: patch } }).catch(() => {});
  };
  const saveSfx = (n: SfxPrefs) => {
    setSfxPrefs(n);
    sfxRef.current = n;
    saveSfxPrefs(n);
  };
  const reactCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of chat) if (c.kind === "chat" && (/^(?:\p{Extended_Pictographic}️?){1,3}$/u.test(c.text.trim()) || /^:s:[0-9a-f-]{36}$/.test(c.text.trim()))) m[c.text.trim()] = (m[c.text.trim()] ?? 0) + 1;
    return m;
  }, [chat]);
  useEffect(() => {
    const t = setTimeout(() => setWelcomeOpen(false), 12000);
    return () => clearTimeout(t);
  }, []);

  function spawnHearts(n: number, e = "❤️") {
    if (!prefsRef.current.liveEmojiAnim || prefsRef.current.liveReduceMotion || prefsRef.current.liveSaver) return;
    const add = Array.from({ length: Math.min(n, 8) }, () => ({ k: ++heartKey.current, x: 10 + Math.random() * 70, e }));
    setHearts((h) => [...h, ...add].slice(-40));
    setTimeout(() => setHearts((h) => h.filter((x) => !add.some((a) => a.k === x.k))), 2600);
  }

  // Tap the video (or the heart) to like, like on TikTok.
  function tapLike() {
    spawnHearts(1);
    likeQueue.current += 1;
    mySent.current += 1;
  }

  // Send queued taps about once a second; hearts from other people appear as the shared like count grows.
  useEffect(() => {
    const t = setInterval(() => {
      const n = likeQueue.current;
      if (n > 0) {
        likeQueue.current = 0;
        api(`/lives/${id}`, { body: { action: "like", n } }).catch(() => {});
      }
    }, 1000);
    return () => clearInterval(t);
  }, [id]);
  const likesNow = info?.likes;
  useEffect(() => {
    if (likesNow === undefined) return;
    if (likesShown.current !== null) {
      const fromOthers = likesNow - likesShown.current - mySent.current;
      if (fromOthers > 0) spawnHearts(fromOthers);
    }
    likesShown.current = likesNow;
    mySent.current = 0;
  }, [likesNow]);

  async function getCoins() {
    try {
      const r = await api<{ coins: number; claimed: number }>("/wallet/daily", { body: {} });
      setCoins(r.coins);
      setToast(r.claimed > 0 ? `+${r.claimed} coins claimed 🎉` : "You already claimed today's coins. Come back tomorrow, or earn coins by inviting friends.");
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  async function shareLive() {
    const url = `${location.origin}/live?watch=${id}`;
    try {
      if (navigator.share) await navigator.share({ title: info?.title ?? "Live on Royal Chat", url });
      else {
        await navigator.clipboard.writeText(url);
        setToast("Live link copied 🔗");
      }
    } catch {
      /* cancelled */
    }
  }

  async function quickGift(giftId: string, cost = 0) {
    if (!hostUserId) return;
    if (coins !== null && coins < cost) {
      setToast("Not enough coins. Tap “Get coins” to claim your daily coins.");
      return;
    }
    try {
      const r = await api<{ coins: number }>("/gifts", { body: { toUserId: hostUserId, gift: giftId, qty: 1, liveId: id } });
      setCoins(r.coins);
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  useEffect(() => {
    chatBox.current?.scrollTo({ top: chatBox.current.scrollHeight });
  }, [chat.length]);
  useEffect(() => {
    if (!floats.length) return;
    const t = setTimeout(() => setFloats((f) => f.slice(1)), 3000);
    return () => clearTimeout(t);
  }, [floats]);

  function react(emoji: string) {
    spawnHearts(1, emoji);
    api(`/lives/${id}`, { body: { action: "chat", text: emoji } }).catch(() => {});
  }

  async function say(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    await api(`/lives/${id}`, { body: { action: "chat", text: t } }).catch((er) => setErr((er as Error).message));
  }

  async function end() {
    ending.current = true;
    await api(`/lives/${id}`, { body: { action: "end" } }).catch(() => {});
    onExit("Your live has ended.");
  }

  const hostName = info?.host?.name ?? "";
  return (
    <div className="live-room">
      <div
        className="live-stage"
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest("button, a, input, form")) tapLike();
        }}
        onTouchStart={(e) => (touchY.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          if (touchY.current === null) return;
          const dy = e.changedTouches[0].clientY - touchY.current;
          touchY.current = null;
          if (dy < -70) hop(1);
          else if (dy > 70) hop(-1);
        }}
      >
        <video ref={video} playsInline autoPlay muted={host} aria-label={host ? "Your camera" : `${hostName}'s live`} />
        <div className="live-top">
          <span className="live-tag">
            <Radio size={12} /> LIVE
          </span>
          <span className="chip-glass">
            <Users size={13} style={{ verticalAlign: "-2px" }} /> {info?.viewers ?? 0} watching
          </span>
          {info?.title && <span className="chip-glass">{info.title}</span>}
          {host && (info?.coins ?? 0) > 0 && <span className="chip-glass">💎 {info?.coins}</span>}
          {info?.recording && <span className="chip-glass" role="status" style={{ color: "#ff3b4e" }}>● REC</span>}
          {!host && info?.host && (
            <button type="button" className={`btn ${following ? "btn-secondary" : "btn-primary"}`} style={{ marginLeft: "auto" }} aria-pressed={!!following} onClick={toggleFollow}>
              {following ? "Following ✓" : `+ Follow ${info.host.name.split(" ")[0]}`}
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-icon" style={{ marginLeft: host || !info?.host ? "auto" : 0, background: "rgba(0,0,0,.5)" }} aria-label={host ? "End live" : "Leave live"} onClick={host ? end : () => onExit()}>
            <X size={18} />
          </button>
        </div>
        {host && camWait && !err && (
          <p role="status" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", margin: 0, padding: 20, textAlign: "center", zIndex: 3 }}>
            <span>
              Your camera is taking a long time to start.
              <br />
              <small className="text-muted">Another app or tab may be using it (Zoom, Meet, another Royal Chat tab). Close it, or allow the camera in the address bar, then </small>
              <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()} style={{ marginTop: 10 }}>
                Try again
              </button>
            </span>
          </p>
        )}
        {!connected && !err && <p style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", margin: 0 }}>Connecting to the live…</p>}
        {err && (
          <p role="alert" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", margin: 0, padding: 20, textAlign: "center", color: "#ffb3bd" }}>
            {err}
          </p>
        )}
        {!host && others.length > 0 && (
          <div className="live-hop">
            <button type="button" aria-label="Previous live" onClick={() => hop(-1)}>
              <ChevronUp size={22} />
            </button>
            <small>Swipe up for the next live</small>
            <button type="button" aria-label="Next live" onClick={() => hop(1)}>
              <ChevronDown size={22} />
            </button>
          </div>
        )}
        {toast && (
          <p role="status" style={{ position: "absolute", top: 64, left: "50%", transform: "translateX(-50%)", margin: 0, padding: "6px 16px", borderRadius: 999, background: "rgba(0,0,0,.7)" }}>
            {toast}
          </p>
        )}
        {hearts.map((h) => (
          <span key={h.k} className="live-heart" style={{ left: `${h.x}%` }} aria-hidden="true">
            {h.e.startsWith(":s:") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/live-assets/${h.e.slice(3)}/file`} alt="" width={44} height={44} style={{ objectFit: "contain" }} />
            ) : (
              h.e
            )}
          </span>
        ))}
        {(info?.likes ?? 0) > 0 && <span className="chip-glass live-likes">❤️ {info?.likes}</span>}
        {!host && info?.invite && !onStage && (
          <div className="live-invite" role="alertdialog" aria-label="Invitation to join the stage">
            <strong>{hostName.split(" ")[0]} invited you on stage 🎤</strong>
            <small>Your camera and voice will be shown next to the host.</small>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-primary" onClick={goOnStage}>
                Join
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => api(`/lives/${id}`, { body: { action: "decline" } }).catch(() => {})}>
                No thanks
              </button>
            </div>
          </div>
        )}
        {Object.keys(gvStreams).length > 0 && (
          <div style={{ position: "absolute", left: 12, bottom: 72, display: "flex", gap: 8, zIndex: 4 }}>
            {Object.entries(gvStreams).map(([gid, ms]) => (
              <video
                key={gid}
                autoPlay
                playsInline
                ref={(el) => {
                  if (el && el.srcObject !== ms) {
                    el.srcObject = ms;
                    void el.play().catch(() => {});
                  }
                }}
                style={{ width: 120, height: 160, objectFit: "cover", borderRadius: 14, border: "2px solid rgba(255,255,255,.5)", background: "#000" }}
              />
            ))}
          </div>
        )}
        {(info?.guests?.length ?? 0) > 0 && <span className="chip-glass live-likes" style={{ top: 92 }}>🎤 {info!.guests!.map((g) => g.name.split(" ")[0]).join(", ")} on stage</span>}
        <div className="live-rail">
          {!host && !onStage && (
            <button type="button" aria-label={info?.raised ? "Lower hand" : "Ask to join the stage"} aria-pressed={!!info?.raised} onClick={() => api(`/lives/${id}`, { body: { action: "raise", on: !info?.raised } }).then(() => setToast(info?.raised ? "Hand lowered" : "Hand raised ✋ The host can bring you on stage")).catch(() => {})}>
              ✋
            </button>
          )}
          {!host && onStage && (
            <button
              type="button"
              aria-label={selfMuted ? "Unmute my microphone" : "Mute my microphone"}
              aria-pressed={selfMuted}
              onClick={() => {
                if (hostMuted.current) return setToast("The host muted you. Ask them to unmute you.");
                const on = !selfMuted;
                selfMutedRef.current = on;
                setSelfMuted(on);
                camStream.current?.getAudioTracks().forEach((t) => (t.enabled = !on));
              }}
            >
              {selfMuted ? "🔇" : "🎤"}
            </button>
          )}
          {!host && onStage && (
            <button type="button" aria-label="Leave the stage" onClick={() => { leaveStageLocal(); void api(`/lives/${id}`, { body: { action: "unstage" } }).catch(() => {}); }}>
              🚪
            </button>
          )}
          {!host && (
            <button type="button" aria-label="Live settings" aria-pressed={setOpen} onClick={() => setSetOpen((o) => !o)}>
              ⚙
            </button>
          )}
          <button type="button" aria-label="Like" onClick={tapLike}>
            ❤️
          </button>
          <button type="button" aria-label="Share this live" onClick={shareLive}>
            🔗
          </button>
        </div>
        {floats.slice(0, 3).map((f) => (
          <span key={f.k} className="live-float">
            {f.emoji}
            <small>{f.who}</small>
          </span>
        ))}
        {setOpen && <LiveSettingsPanel host={host} liveId={id} hostId={info?.host?.id ?? ""} settings={info?.settings} pinned={info?.pinned ?? ""} prefs={prefs} onPrefs={savePrefs} sfx={sfxPrefs} onSfx={saveSfx} onToast={setToast} onSpeaker={applySpeaker} onClose={() => setSetOpen(false)} />}
        {!host && welcomeOpen && info?.settings?.welcome && (
          <div role="status" style={{ position: "absolute", top: 64, left: "50%", transform: "translateX(-50%)", zIndex: 4, padding: "8px 16px", borderRadius: 999, background: "rgba(10,10,40,.85)", border: "1px solid rgba(255,255,255,.2)", maxWidth: "90%", textAlign: "center" }}>
            👋 {info.settings.welcome}
          </div>
        )}
        {host && fxOpen && (
          <div role="dialog" aria-label="Video effects" style={{ position: "absolute", left: 12, bottom: 64, width: "min(420px, calc(100% - 24px))", maxHeight: "60%", overflowY: "auto", padding: 12, borderRadius: 16, background: "rgba(10,10,40,.95)", display: "grid", gap: 8, zIndex: 5 }}>
            <strong>✨ Your look</strong>
            <div className="meet-bgs">
              <button type="button" className={`meet-bg ${fx.bg === "none" ? "sel" : ""}`} onClick={() => applyFx({ bg: "none", image: null })}>None</button>
              <button type="button" className={`meet-bg ${fx.bg === "blur" ? "sel" : ""}`} onClick={() => applyFx({ bg: "blur", image: null })}>Blur</button>
              <button type="button" className={`meet-bg ${fx.bg === "blur-strong" ? "sel" : ""}`} onClick={() => applyFx({ bg: "blur-strong", image: null })}>Strong blur</button>
              {presets.map((b) => (
                <button key={b.id} type="button" className={`meet-bg ${fx.bg === "image" && fx.image === b.url ? "sel" : ""}`} style={{ backgroundImage: `url(${b.url})` }} aria-label={`Background: ${b.name}`} onClick={() => applyFx({ bg: "image", image: b.url })}>
                  <span>{b.name}</span>
                </button>
              ))}
            </div>
            {assetBgs.length > 0 && <small className="text-muted">Approved backgrounds</small>}
            {assetBgs.length > 0 && (
              <div className="meet-bgs">
                {assetBgs.map((b) => {
                  const url = `/api/live-assets/${b.id}/file`;
                  return (
                    <button key={b.id} type="button" className={`meet-bg ${fx.bg === "image" && fx.image === url ? "sel" : ""}`} style={{ backgroundImage: `url(${url})` }} aria-label={`Background: ${b.name}`} onClick={() => applyFx({ bg: "image", image: url })}>
                      <span>{b.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <small className="text-muted">The first time, a small model downloads (about 250 KB plus the engine). Your video stays on your device for this.</small>
            <label className="check-row"><input type="checkbox" checked={fx.touchUp} onChange={(e) => applyFx({ touchUp: e.target.checked })} /> Touch up my appearance</label>
            <label className="check-row"><input type="checkbox" checked={fx.light} onChange={(e) => applyFx({ light: e.target.checked })} /> Brighten (low light)</label>
            {([["bright", "Brightness", 60, 150], ["contrast", "Contrast", 60, 150], ["sat", "Color", 0, 200], ["warm", "Warmth", -50, 50]] as const).map(([k, label, min, max]) => (
              <label key={k} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ width: 84 }}>{label}</span>
                <input type="range" min={min} max={max} value={(fx.tune ?? NO_TUNE)[k]} aria-label={label} style={{ flex: 1 }} onChange={(e) => applyFx({ tune: { ...(fxRef.current.tune ?? NO_TUNE), [k]: Number(e.target.value) } })} />
              </label>
            ))}
            <button type="button" className="btn btn-ghost" onClick={() => applyFx({ bg: "none", image: null, touchUp: false, light: false, tune: NO_TUNE })}>
              Reset all
            </button>
          </div>
        )}
        {host && musicOpen && (
          <div role="dialog" aria-label="Background music" style={{ position: "absolute", left: 12, bottom: 64, width: "min(340px, calc(100% - 24px))", maxHeight: "50%", overflowY: "auto", padding: 12, borderRadius: 16, background: "rgba(10,10,40,.95)", display: "grid", gap: 8, zIndex: 5 }}>
            <strong>🎵 Music for your live</strong>
            <small className="text-muted">Everyone watching hears the song with your voice. Use headphones so it doesn&apos;t echo.</small>
            {musicTitle && (
              <>
                <small>Now playing: <b>{musicTitle}</b></small>
                <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  Volume
                  <input type="range" min={0.05} max={1} step={0.05} value={musicVol} onChange={(e) => { const v = Number(e.target.value); setMusicVol(v); if (eng.current) eng.current.gain.gain.value = v; }} aria-label="Music volume" style={{ flex: 1 }} />
                </label>
                <button type="button" className="btn btn-secondary" onClick={stopMusic}>Stop music</button>
              </>
            )}
            {songs.length === 0 && <small className="text-muted">No songs in the library yet. Add some in Radio.</small>}
            {songs.map((t) => (
              <button key={t.id} type="button" className="btn btn-ghost" style={{ justifyContent: "flex-start", textAlign: "left" }} onClick={() => startMusic(t)}>
                ▶ {t.title}{t.artist ? ` · ${t.artist}` : ""}
              </button>
            ))}
          </div>
        )}
        <div style={{ position: "absolute", left: 12, bottom: 12, display: "flex", gap: 8 }}>
          {host ? (
            <>
              <button type="button" className="btn btn-secondary btn-icon" aria-label={muted ? "Unmute" : "Mute"} onClick={() => { stream.current?.getAudioTracks().forEach((t) => (t.enabled = muted)); setMuted(!muted); }}>
                {muted ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
              <button type="button" className="btn btn-secondary btn-icon" aria-label="Live settings" aria-pressed={setOpen} onClick={() => { setSetOpen((o) => !o); setFxOpen(false); setMusicOpen(false); }}>
                ⚙
              </button>
              <button type="button" className="btn btn-secondary btn-icon" aria-label={recording ? "Stop recording" : "Record this live"} aria-pressed={recording} onClick={recording ? stopLiveRec : askRec} style={recording ? { background: "#e5162f" } : undefined}>
                {recording ? "⏹" : "⏺"}
              </button>
              <button type="button" className="btn btn-secondary btn-icon" aria-label="Video effects" aria-pressed={fxActive(fx)} onClick={() => { setFxOpen((o) => !o); setMusicOpen(false); setSetOpen(false); if (!presets.length) setPresets(presetBackgrounds()); api<{ backgrounds: { id: string; name: string }[] }>("/live-assets").then((r) => setAssetBgs(r.backgrounds)).catch(() => {}); }} style={fxActive(fx) ? { background: "var(--accent, #6f6cff)" } : undefined}>
                ✨
              </button>
              <button type="button" className="btn btn-secondary btn-icon" aria-label="Background music" aria-pressed={!!musicTitle} onClick={() => { setMusicOpen((o) => !o); setFxOpen(false); api<{ tracks: { id: string; title: string; artist: string }[] }>("/music").then((r) => setSongs(r.tracks)).catch(() => {}); }} style={musicTitle ? { background: "var(--accent, #6f6cff)" } : undefined}>
                🎵
              </button>
              <button type="button" className="btn btn-secondary btn-icon" aria-label={camOff ? "Camera on" : "Camera off"} onClick={() => { stream.current?.getVideoTracks().forEach((t) => (t.enabled = camOff)); setCamOff(!camOff); }}>
                {camOff ? <VideoOff size={18} /> : <Video size={18} />}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => connectViewer()}>
              Reconnect
            </button>
          )}
        </div>
        {!host && (
          <div className="live-quick" aria-label="Quick gifts">
            <span className="gift-coins">
              <Coins size={14} /> {coins ?? "…"}
            </span>
            {[
              ["heart", "💖", 5],
              ["rose", "🌹", 10],
              ["tulip", "🌷", 10],
              ["blossom", "🌸", 12],
              ["sunflower", "🌻", 15],
              ["bouquet", "💐", 30],
              ["diamond", "💎", 100],
              ["crown", "👑", 200],
            ].map(([gid, emoji, cost]) => (
              <button key={gid as string} type="button" className={`live-quick-btn ${(coins ?? 0) < (cost as number) ? "poor" : ""}`} aria-label={`Send ${gid} for ${cost} coins`} onClick={() => quickGift(gid as string, cost as number)}>
                {emoji}
                <small>{cost}</small>
              </button>
            ))}
            <button type="button" className="live-quick-btn coin-btn" aria-label="Get coins" onClick={getCoins}>
              🪙
              <small>Get coins</small>
            </button>
            <button type="button" className="live-quick-btn more" aria-label="More gifts" aria-pressed={gifts} onClick={() => setGifts((g) => !g)}>
              <Gift size={20} />
              <small>More</small>
            </button>
          </div>
        )}
      </div>

      <div className="live-side">
        {(host || info?.role === "mod") && (
          <div className="live-people" aria-label="People watching">
            <b>
              <Users size={14} style={{ verticalAlign: "-2px" }} /> Watching ({info?.viewerList?.length ?? 0})
            </b>
            {host && (info?.guests?.length ?? 0) === 0 && (info?.viewerList?.length ?? 0) > 0 && (
              <small className="text-muted" style={{ display: "block", padding: "4px 0" }}>
                🎤 Viewers can listen but not speak. To talk with someone, tap <b>Bring on stage</b> next to their name. Then you will hear them.
              </small>
            )}
            {host && (info?.guests?.length ?? 0) > 0 && (
              <small className="text-muted" style={{ display: "block", padding: "4px 0" }}>
                🎧 Use headphones while someone is on stage. Without them your speakers feed their voice back into your microphone and they hear an echo.
              </small>
            )}
            {host && info?.guests?.map((g) => (
              <div key={g.id} className="live-person">
                <span>
                  🎤 On stage: {g.name}{" "}
                  <span aria-label="Guest sound level" title="If these bars move when they talk, their voice is reaching you" style={{ display: "inline-flex", gap: 2, alignItems: "flex-end", height: 14 }}>
                    {[0.1, 0.3, 0.5, 0.7].map((t) => (
                      <i key={t} style={{ width: 3, height: 4 + t * 10, borderRadius: 2, background: (guestLevels[g.id] ?? 0) >= t ? "#3ddc84" : "rgba(255,255,255,.3)" }} />
                    ))}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  aria-pressed={mutedGuests.includes(g.id)}
                  onClick={() => {
                    const on = !mutedGuests.includes(g.id);
                    if (on) guestMutedRef.current.add(g.id);
                    else guestMutedRef.current.delete(g.id);
                    setMutedGuests((m) => (on ? [...m, g.id] : m.filter((x) => x !== g.id)));
                    const gn = guestGain.current.get(g.id);
                    if (gn) gn.gain.value = on ? 0 : 1;
                    void sendSig(g.id, { type: "g-mute", on });
                  }}
                >
                  {mutedGuests.includes(g.id) ? "Unmute" : "Mute"}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => api(`/lives/${id}`, { body: { action: "unstage", userId: g.id } }).catch((e) => setToast((e as Error).message))}>
                  Remove
                </button>
              </div>
            ))}
            {host && info?.visibility === "private" && (
              <div className="live-person" style={{ display: "grid", gap: 6 }}>
                <strong>🔒 Private live: invite people</strong>
                {friendsToInvite.length === 0 && <small className="text-muted">Add friends first, then invite them here.</small>}
                {friendsToInvite.map((f) => (
                  <div key={f.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <span>{f.displayName}</span>
                    <button type="button" className="btn btn-secondary" onClick={() => api(`/lives/${id}`, { body: { action: "invite_watch", userId: f.id } }).then(() => setToast(`Invited ${f.displayName.split(" ")[0]}`)).catch((e) => setToast((e as Error).message))}>
                      Invite
                    </button>
                  </div>
                ))}
              </div>
            )}
            {info?.viewerList?.length === 0 && <small className="text-muted">Nobody yet. Share your live with the 🔗 button.</small>}
            {info?.viewerList?.map((v) => (
              <div key={v.id} className="live-person">
                <span>
                  {v.raised ? "✋ " : ""}
                  {v.name}
                </span>
                {v.mod && <span className="role-tag">Mod</span>}
                {v.muted && <span className="role-tag" style={{ background: "#ff3b4e" }}>Muted</span>}
                {host && !info.guests?.some((g) => g.id === v.id) && (
                  <button type="button" className="btn btn-secondary" onClick={() => api(`/lives/${id}`, { body: { action: "invite", userId: v.id } }).then(() => setToast(`Invited ${v.name.split(" ")[0]} on stage`)).catch((e) => setToast((e as Error).message))}>
                    Bring on stage
                  </button>
                )}
                {host && (
                  <button type="button" className="btn btn-ghost" onClick={() => api(`/lives/${id}`, { body: { action: "mod", userId: v.id, on: !v.mod } }).then(() => setToast(v.mod ? `${v.name.split(" ")[0]} is no longer a moderator` : `${v.name.split(" ")[0]} is now a moderator`)).catch((e) => setToast((e as Error).message))}>
                    {v.mod ? "Remove mod" : "Make mod"}
                  </button>
                )}
                {(host || !v.mod) && (
                  <button type="button" className="btn btn-ghost" onClick={() => api(`/lives/${id}`, { body: { action: "mutechat", userId: v.id, on: !v.muted } }).then(() => setToast(v.muted ? "They can chat again" : "Muted in the chat")).catch((e) => setToast((e as Error).message))}>
                    {v.muted ? "Allow chat" : "Mute chat"}
                  </button>
                )}
                {(host || !v.mod) && <button type="button" className="btn btn-ghost" onClick={() => window.confirm(`Remove ${v.name} from your live? They won't be able to rejoin it.`) && api(`/lives/${id}`, { body: { action: "kick", userId: v.id } }).then(() => setToast(`Removed ${v.name.split(" ")[0]}`)).catch((e) => setToast((e as Error).message))}>
                  Kick out
                </button>}
              </div>
            ))}
          </div>
        )}
        {info?.pinned && !prefs.liveHideChat && (
          <div role="note" style={{ padding: "6px 12px", borderRadius: 12, background: "rgba(255,211,107,.15)", fontSize: 14 }}>
            📌 {info.pinned}
          </div>
        )}
        <div className="live-chat" ref={chatBox} aria-live="polite" style={prefs.liveHideChat ? { display: "none" } : undefined}>
          {chat.length === 0 && <p className="text-muted">No messages yet. Say hi 👋</p>}
          {chat.filter((c) => c.kind !== "sfx").map((c) => (
            <p key={c.n} className={c.kind === "gift" ? "gift-line" : c.kind === "join" ? "join-line" : c.kind === "follow" ? "gift-line" : undefined}>
              {c.kind === "gift" ? (
                <>
                  {c.emoji} {c.name} sent {c.qty && c.qty > 1 ? `${c.qty} × ` : "a "}
                  {c.text}
                </>
              ) : c.kind === "follow" ? (
                <>
                  ➕ <b>{c.name}</b> followed the host
                </>
              ) : c.kind === "join" ? (
                <>
                  {c.name} joined
                </>
              ) : (
                <>
                  <strong style={{ color: "#9fb1ff" }}>{c.name}: </strong>
                  {/^:s:[0-9a-f-]{36}$/.test(c.text) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/live-assets/${c.text.slice(3)}/file`} alt="sticker" width={28} height={28} style={{ objectFit: "contain", verticalAlign: "middle" }} />
                  ) : (
                    c.text
                  )}
                </>
              )}
            </p>
          ))}
        </div>
        {others.length > 0 && (
          <div className="live-others" aria-label="Other lives">
            <b>{others.length} other live{others.length > 1 ? "s" : ""} now</b>
            <div>
              {others.slice(0, 8).map((l) =>
                host ? (
                  <a key={l.id} href={`/live?watch=${l.id}`} target="_blank" rel="noopener" className="live-other">
                    <Avatar name={l.host.name} size={34} ring="new" userId={l.host.id} v={l.host.avatarV} />
                    <span>{l.host.name.split(" ")[0]}</span>
                    <small>👁 {l.viewers}</small>
                  </a>
                ) : (
                  <button key={l.id} type="button" className="live-other" onClick={() => onSwitch(l.id)}>
                    <Avatar name={l.host.name} size={34} ring="new" userId={l.host.id} v={l.host.avatarV} />
                    <span>{l.host.name.split(" ")[0]}</span>
                    <small>👁 {l.viewers}</small>
                  </button>
                ),
              )}
            </div>
          </div>
        )}
        {(info?.top?.length ?? 0) > 0 && (
          <div className="top-gifters" aria-label="Top gifters">
            <b>Top gifters</b>
            {info!.top!.slice(0, 3).map((g, i) => (
              <span key={g.id}>
                {["🥇", "🥈", "🥉"][i]} {g.name.split(" ")[0]} 💎{g.coins}
              </span>
            ))}
          </div>
        )}
        <div className="live-react" role="group" aria-label="Reactions">
          {((info?.packEmojis?.length ?? 0) > 0 ? info!.packEmojis! : ["❤️", "😂", "🔥", "👏", "😍", "😮", "👍", "🎉", "😢", "🚀", "💯", "👑"]).map((e) => (
            <button key={e} type="button" aria-label={`React ${e}`} disabled={!host && info?.settings?.reactions === false} title={!host && info?.settings?.reactions === false ? "The host turned off reactions" : undefined} onClick={() => react(e)} style={{ position: "relative" }}>
              {e}
              {(reactCounts[e] ?? 0) > 0 && <small style={{ position: "absolute", top: -6, right: -4, fontSize: 10, background: "rgba(0,0,0,.6)", borderRadius: 8, padding: "0 4px" }}>{reactCounts[e]}</small>}
            </button>
          ))}
          {(info?.packStickers ?? []).map((st) => (
            <button key={st.id} type="button" aria-label={`React ${st.name}`} disabled={!host && info?.settings?.reactions === false} onClick={() => react(`:s:${st.id}`)} style={{ position: "relative" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/live-assets/${st.id}/file`} alt="" width={26} height={26} style={{ objectFit: "contain" }} />
              {(reactCounts[`:s:${st.id}`] ?? 0) > 0 && <small style={{ position: "absolute", top: -6, right: -4, fontSize: 10, background: "rgba(0,0,0,.6)", borderRadius: 8, padding: "0 4px" }}>{reactCounts[`:s:${st.id}`]}</small>}
            </button>
          ))}
        </div>
        {emojiOpen && (
          <div className="live-emoji-grid" role="group" aria-label="Emoji">
            {"😀😃😄😁😆😅🤣😂🙂😉😊😇🥰😍🤩😘😋😜🤪😎🤓🥳😏😒😞😔😟😕🙁😣😖😫😩🥺😢😭😤😠😡🤯😳🥵🥶😱😨🤗🤔🤭🤫😶😐😬🙄😴🤤👍👎👏🙌🙏💪🤝👋🤞✌️🤟🤙👌❤️🧡💛💚💙💜🖤💔💖💕🔥✨🎉🎊🎁🌹🌷🌸🌺🌻💐💯✅❌⭐🌟💎👑🏆🚀🎂🍕🍔🍟🍿☕🍻".match(/\p{Extended_Pictographic}\uFE0F?/gu)?.map((e, i) => (
              <button key={i} type="button" onClick={() => setText((t) => (t + e).slice(0, 300))}>
                {e}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={say} style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Emoji" aria-pressed={emojiOpen} onClick={() => setEmojiOpen((o) => !o)}>
            😊
          </button>
          <input className="input" aria-label="Say something" placeholder="Say something…" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn btn-primary btn-icon" aria-label="Send">
            <Send size={18} />
          </button>
          {!host && (
            <button type="button" className="btn btn-secondary btn-icon" aria-label="Send a gift" aria-pressed={gifts} onClick={() => setGifts((g) => !g)}>
              <Gift size={18} />
            </button>
          )}
        </form>
        {!host && gifts && info?.host && <GiftTray toUserId={info.host.id} toName={info.host.name} liveId={id} compact />}
        {!host && info?.host && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              const reason = window.prompt("Report this live. What is wrong?\n1 = Abuse or harassment\n2 = Nudity or sexual content\n3 = Violence or danger\n4 = Scam or spam\n5 = Something else", "1");
              const map: Record<string, string> = { "1": "Abuse", "2": "Sexual content", "3": "Violence", "4": "Scam or spam", "5": "Other" };
              if (reason && map[reason]) void api(`/lives/${id}`, { body: { action: "report", reason: map[reason] } }).then(() => setToast("Thanks. We'll look into this live.")).catch((e) => setToast((e as Error).message));
            }}
          >
            🚩 Report this live
          </button>
        )}
        {!host && info?.host && (
          <button type="button" className="btn btn-ghost" onClick={() => setProfile(info.host!.id)}>
            View {info.host.name.split(" ")[0]}’s profile
          </button>
        )}
      </div>
      {profile && <MemberProfile userId={profile} onClose={() => setProfile(null)} />}
    </div>
  );
}

export default function LiveView() {
  const watch = useSearchParams().get("watch");
  const [lives, setLives] = useState<LiveItem[]>([]);
  const [room, setRoom] = useState<{ id: string; host: boolean } | null>(watch ? { id: watch, host: false } : null);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [vis, setVis] = useState<"public" | "followers" | "private">("public");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"" | "friends" | "following" | "popular">("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    api<{ lives: LiveItem[] }>(`/lives?q=${encodeURIComponent(q.trim())}&filter=${filter}`).then((r) => setLives(r.lives)).catch(() => {});
  }, [q, filter]);
  useEffect(() => {
    if (room) return;
    const first = setTimeout(load, 0);
    const t = setInterval(load, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load, room]);

  async function goLive(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote("");
    try {
      const r = await api<{ id: string }>("/lives", { body: { title, description: desc, visibility: vis } });
      setRoom({ id: r.id, host: true });
    } catch (er) {
      setNote((er as Error).message);
    }
    setBusy(false);
  }

  if (room)
    return (
      <Room
        key={room.id}
        id={room.id}
        host={room.host}
        onSwitch={(nid) => setRoom({ id: nid, host: false })}
        onExit={(m) => {
          setRoom(null);
          if (m) setNote(m);
          load();
        }}
      />
    );

  return (
    <div className="live-page">
      <header>
        <h2 style={{ margin: 0 }}>Live</h2>
        <p className="text-muted" style={{ margin: 0 }}>Go live from your camera. Friends can watch, chat and send you gifts.</p>
      </header>
      <form onSubmit={goLive} style={{ display: "grid", gap: 8, maxWidth: 560 }}>
        <input className="input" aria-label="Live title" placeholder="Live title (optional)" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="input" aria-label="Live description" placeholder="Description (optional)" maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {([["public", "🌍 Public"], ["followers", "👥 Followers only"], ["private", "🔒 Private (invite)"]] as const).map(([v, label]) => (
            <button key={v} type="button" className="btn btn-secondary" aria-pressed={vis === v} style={vis === v ? { background: "rgba(111,140,255,.35)" } : undefined} onClick={() => setVis(v)}>
              {label}
            </button>
          ))}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Radio size={16} /> Go live
          </button>
        </div>
      </form>
      {note && <p role="status" className="text-muted">{note}</p>}
      <a href="/earnings" className="btn btn-ghost" style={{ justifySelf: "start" }}>💎 Creator earnings and top supporters</a>
      <h3 style={{ margin: "8px 0 0" }}>Live now</h3>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input className="input" style={{ flex: 1, minWidth: 180, maxWidth: 320 }} aria-label="Search live broadcasts" placeholder="Search by name or title" value={q} onChange={(e) => setQ(e.target.value)} />
        {([["", "All"], ["following", "Following"], ["friends", "Friends"], ["popular", "Popular"]] as const).map(([v, label]) => (
          <button key={v} type="button" className="btn btn-secondary" aria-pressed={filter === v} style={filter === v ? { background: "rgba(111,140,255,.35)" } : undefined} onClick={() => setFilter(v)}>
            {label}
          </button>
        ))}
      </div>
      {lives.length === 0 && <p className="text-muted">No one is live right now. Be the first!</p>}
      <div className="live-grid">
        {lives.map((l) => (
          <button key={l.id} type="button" className="live-card" onClick={() => setRoom({ id: l.id, host: l.mine })}>
            <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <Avatar name={l.host.name} size={44} userId={l.host.id} v={l.host.avatarV} />
              <strong>
                {l.host.name}
                {l.host.verified && <VerifiedBadge />}
              </strong>
            </span>
            <span>{l.title}{l.visibility && l.visibility !== "public" ? (l.visibility === "private" ? " 🔒" : " 👥") : ""}</span>
            {l.description && <small className="text-muted">{l.description}</small>}
            <span style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="live-tag">
                <Radio size={12} /> LIVE
              </span>
              <span className="text-muted">{l.viewers} watching</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
