import { useLocalSearchParams, useRouter } from "expo-router";
import { createAudioPlayer, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import LiveSettingsSheet, { type HostSettings, type LivePrefs, type Sound } from "@/components/LiveSettingsSheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, PermissionsAndroid, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import InCallManager from "react-native-incall-manager";
import { ChevronDown, ChevronUp, Coins, Gift, Hand, Mic, MicOff, Send, Users, Video, VideoOff, X } from "lucide-react-native";
import { MediaStream, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, RTCView, mediaDevices } from "react-native-webrtc";
import GiftSheet from "@/components/GiftSheet";
import { T, inputStyle } from "@/components/ui";
import { API_URL, api, type Wallet } from "@/lib/api";
import { adaptVideo, watchLink } from "@/lib/rtc";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type Chat = { n: number; kind: "chat" | "gift" | "join" | "follow" | "sfx"; user: string; name: string; text: string; emoji?: string; qty?: number };
type Ice = { urls: string | string[]; username?: string; credential?: string }[];
type Sig = { n: number; from: string; data: { type: "offer" | "answer" | "g-offer" | "g-answer" | "gv-offer" | "gv-answer"; sdp: string; gid?: string } | { type: "g-mute"; on: boolean } | { type: "g-ice" | "gv-ice" | "gv-ice-v"; gid?: string; candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null } } | { type: "ice"; candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null } } };
type State = { ended: boolean; settings?: HostSettings; pinned?: string; outro?: string; guests?: { id: string; name: string }[]; visibility?: "public" | "followers" | "private"; music?: { id: string; title: string; durationMs: number; startedAt: number; serverTime: number } | null; kicked?: boolean; viewerList?: { id: string; name: string; raised: boolean; mod?: boolean; muted?: boolean }[]; role?: "host" | "mod" | "viewer"; title?: string; host?: { id: string; name: string }; viewers?: number; coins?: number; guest?: { id: string; name: string } | null; invite?: boolean; raised?: boolean; top?: { id: string; name: string; coins: number }[]; chat?: Chat[]; iceServers?: Ice };
type LiveItem = { id: string; host: { id: string; name: string }; viewers: number };

/** A live room: the host streams their camera; viewers watch, chat, follow, send gifts and can hop to the next live. */
export default function LiveRoom() {
  const { id, host: hostParam } = useLocalSearchParams<{ id: string; host?: string }>();
  const host = hostParam === "1";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { token, me } = useSession();
  const pcs = useRef(new Map<string, RTCPeerConnection>());
  const pendingIce = useRef(new Map<string, Sig["data"][]>());
  const stream = useRef<MediaStream | null>(null);
  const ice = useRef<Ice>([{ urls: "stun:stun.l.google.com:19302" }]);
  const lastChat = useRef(0);
  const lastSig = useRef(0);
  const polling = useRef(false);
  const ending = useRef(false);
  const [info, setInfo] = useState<State | null>(null);
  const [chat, setChat] = useState<Chat[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [connected, setConnected] = useState(host);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [coins, setCoins] = useState<number | null>(null);
  const [gifts, setGifts] = useState(false);
  const [toast, setToast] = useState("");
  const [others, setOthers] = useState<LiveItem[]>([]);
  const [onStage, setOnStage] = useState(false);
  const [people, setPeople] = useState(false);
  // Live settings and sound effects (the same ones as on the website)
  const [setSheet, setSetSheet] = useState(false);
  const [lprefs, setLprefs] = useState<LivePrefs>({ liveSfx: true, liveMusic: true, liveEmojiAnim: true, liveGiftAnim: true, liveReduceMotion: false, liveHideChat: false, liveSaver: false });
  const lprefsRef = useRef(lprefs);
  const [sounds, setSounds] = useState<Sound[]>([]);
  const soundsRef = useRef<Sound[]>([]);
  const [sfxVol, setSfxVol] = useState(0.6);
  const sfxVolRef = useRef(0.6);
  const sfxBusy = useRef(0);
  const firstPoll = useRef(true);
  const [friends, setFriends] = useState<{ id: string; displayName: string }[]>([]);
  // Music for the live: the host picks a song and every phone and browser plays it in step (the phone can't mix it into the video).
  const [musicPanel, setMusicPanel] = useState(false);
  const [songs, setSongs] = useState<{ id: string; title: string; artist: string }[]>([]);
  const mPlayer = useAudioPlayer(null);
  const mStatus = useAudioPlayerStatus(mPlayer);
  const mSkew = useRef(0);
  const mLoaded = useRef(false);
  const mKey = useRef("");
  const [mutedGuests, setMutedGuests] = useState<string[]>([]);
  const [selfMuted, setSelfMuted] = useState(false);
  const hostMuted = useRef(false);
  const selfMutedRef = useRef(false);
  // Phone host + guest: the host relays the guest to each viewer as a second picture, shown as two tiles.
  // Up to 3 guests: the host relays each guest to every viewer as another picture, shown in a grid of tiles.
  const guestIds = useRef(new Set<string>());
  const guestMs = useRef(new Map<string, MediaStream>());
  const [guestUrls, setGuestUrls] = useState<Record<string, string>>({});
  const [gvUrls, setGvUrls] = useState<Record<string, string>>({});
  const gvUrlsRef = useRef<Record<string, string>>({});
  const camStream = useRef<MediaStream | null>(null);
  const stageSince = useRef(0);
  const meId = useRef<string | null>(null);
  const [floats, setFloats] = useState<{ k: number; emoji: string; who: string }[]>([]);

  const sendSig = useCallback((to: string | null, data: unknown) => api(`/lives/${id}/signal`, { token, body: { to, data } }).catch(() => {}), [id, token]);

  const hostHandle = useCallback(
    async (s: Sig) => {
      const v = s.from;
      const flush = async (key: string, pc: RTCPeerConnection, ty: string) => {
        for (const c of pendingIce.current.get(key)?.splice(0) ?? []) if (c.type === ty && "candidate" in c) await pc.addIceCandidate(new RTCIceCandidate(c.candidate)).catch(() => {});
      };
      if (s.data.type === "g-offer" && guestIds.current.has(v)) {
        pcs.current.get(`guest:${v}`)?.close();
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        pcs.current.set(`guest:${v}`, pc);
        stream.current?.getAudioTracks().forEach((t) => pc.addTrack(t, stream.current!)); // the guest hears me
        pc.addEventListener("track", (e) => {
          if (e.streams[0]) {
            guestMs.current.set(v, e.streams[0]);
            setGuestUrls((u) => ({ ...u, [v]: e.streams[0].toURL() }));
          }
        });
        pc.addEventListener("icecandidate", (e) => e.candidate && sendSig(v, { type: "g-ice", candidate: e.candidate.toJSON() }));
        await pc.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: s.data.sdp }));
        await flush(`guest:${v}`, pc, "g-ice");
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSig(v, { type: "g-answer", sdp: answer.sdp });
        return;
      }
      if (s.data.type === "g-ice" || s.data.type === "gv-ice-v") {
        const key = s.data.type === "g-ice" ? `guest:${v}` : `gv:${v}:${s.data.gid ?? ""}`;
        const pc = pcs.current.get(key);
        if (pc?.remoteDescription) await pc.addIceCandidate(new RTCIceCandidate(s.data.candidate)).catch(() => {});
        else pendingIce.current.set(key, [...(pendingIce.current.get(key) ?? []), s.data]);
        return;
      }
      if (s.data.type === "gv-offer") {
        const gid = s.data.gid ?? "";
        const gm = guestMs.current.get(gid);
        if (!gm) return;
        const key = `gv:${v}:${gid}`;
        pcs.current.get(key)?.close();
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        pcs.current.set(key, pc);
        gm.getTracks().forEach((t) => pc.addTrack(t, gm));
        pc.addEventListener("icecandidate", (e) => e.candidate && sendSig(v, { type: "gv-ice", gid, candidate: e.candidate.toJSON() }));
        await pc.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: s.data.sdp }));
        await flush(key, pc, "gv-ice-v");
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSig(v, { type: "gv-answer", gid, sdp: answer.sdp });
        return;
      }
      if (s.data.type === "offer") {
        pcs.current.get(v)?.close();
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        pcs.current.set(v, pc);
        stream.current?.getTracks().forEach((t) => pc.addTrack(t, stream.current!));
        pc.addEventListener("icecandidate", (e) => e.candidate && sendSig(v, { type: "ice", candidate: e.candidate.toJSON() }));
        await pc.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: s.data.sdp }));
        for (const c of pendingIce.current.get(v)?.splice(0) ?? []) if (c.type === "ice") await pc.addIceCandidate(new RTCIceCandidate(c.candidate)).catch(() => {});
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSig(v, { type: "answer", sdp: answer.sdp });
      } else if (s.data.type === "ice") {
        const pc = pcs.current.get(v);
        if (pc?.remoteDescription) await pc.addIceCandidate(new RTCIceCandidate(s.data.candidate)).catch(() => {});
        else pendingIce.current.set(v, [...(pendingIce.current.get(v) ?? []), s.data]);
      }
    },
    [sendSig],
  );

  const connectViewer = useCallback(async () => {
    pcs.current.get("host")?.close();
    setConnected(false);
    const pc = new RTCPeerConnection({ iceServers: ice.current });
    pcs.current.set("host", pc);
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });
    pc.addEventListener("track", (e) => {
      if (e.streams[0]) {
        setStreamUrl(e.streams[0].toURL());
        setConnected(true);
      }
    });
    pc.addEventListener("icecandidate", (e) => e.candidate && sendSig(null, { type: "ice", candidate: e.candidate.toJSON() }));
    const offer = await pc.createOffer({});
    await pc.setLocalDescription(offer);
    await sendSig(null, { type: "offer", sdp: offer.sdp });
  }, [sendSig]);

  const viewerHandle = useCallback(async (s: Sig) => {
    const pc = pcs.current.get("host");
    if (!pc) return;
    if (s.data.type === "answer") {
      if (pc.signalingState === "have-local-offer") await pc.setRemoteDescription(new RTCSessionDescription({ type: "answer", sdp: s.data.sdp }));
      for (const c of pendingIce.current.get("host")?.splice(0) ?? []) if (c.type === "ice") await pc.addIceCandidate(new RTCIceCandidate(c.candidate)).catch(() => {});
    } else if (s.data.type === "ice") {
      if (pc.remoteDescription) await pc.addIceCandidate(new RTCIceCandidate(s.data.candidate)).catch(() => {});
      else pendingIce.current.set("host", [...(pendingIce.current.get("host") ?? []), s.data]);
    }
  }, []);

  // Stage (viewer): the host answers my camera offer, and we swap network candidates.
  const stageHandle = useCallback(async (s: Sig) => {
    if (s.data.type === "g-mute") {
      const on = s.data.on;
      hostMuted.current = on;
      selfMutedRef.current = on;
      setSelfMuted(on);
      camStream.current?.getAudioTracks().forEach((t) => (t.enabled = !on));
      setToast(on ? "The host muted you 🔇" : "The host unmuted you 🎤");
      return;
    }
    const pc = pcs.current.get("gpc");
    if (!pc) return;
    if (s.data.type === "g-answer") {
      if (pc.signalingState === "have-local-offer") await pc.setRemoteDescription(new RTCSessionDescription({ type: "answer", sdp: s.data.sdp }));
      for (const c of pendingIce.current.get("gpc")?.splice(0) ?? []) if (c.type === "g-ice") await pc.addIceCandidate(new RTCIceCandidate(c.candidate)).catch(() => {});
    } else if (s.data.type === "g-ice") {
      if (pc.remoteDescription) await pc.addIceCandidate(new RTCIceCandidate(s.data.candidate)).catch(() => {});
      else pendingIce.current.set("gpc", [...(pendingIce.current.get("gpc") ?? []), s.data]);
    }
  }, []);

  // Viewer of a phone host with guests: ask the host for each guest's picture too.
  const connectGv = useCallback(
    async (gid: string) => {
      pcs.current.get(`gv:${gid}`)?.close();
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      pcs.current.set(`gv:${gid}`, pc);
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.addEventListener("track", (e) => {
        if (e.streams[0]) {
          gvUrlsRef.current = { ...gvUrlsRef.current, [gid]: e.streams[0].toURL() };
          setGvUrls(gvUrlsRef.current);
        }
      });
      pc.addEventListener("icecandidate", (e) => e.candidate && sendSig(null, { type: "gv-ice-v", gid, candidate: e.candidate.toJSON() }));
      const offer = await pc.createOffer({});
      await pc.setLocalDescription(offer);
      await sendSig(null, { type: "gv-offer", gid, sdp: offer.sdp });
    },
    [sendSig],
  );
  const gvHandle = useCallback(async (s: Sig) => {
    if (s.data.type !== "gv-answer" && s.data.type !== "gv-ice") return;
    const gid = s.data.gid ?? "";
    const pc = pcs.current.get(`gv:${gid}`);
    if (!pc) return;
    if (s.data.type === "gv-answer") {
      if (pc.signalingState === "have-local-offer") await pc.setRemoteDescription(new RTCSessionDescription({ type: "answer", sdp: s.data.sdp }));
      for (const c of pendingIce.current.get(`gv:${gid}`)?.splice(0) ?? []) if (c.type === "gv-ice") await pc.addIceCandidate(new RTCIceCandidate(c.candidate)).catch(() => {});
    } else if (s.data.type === "gv-ice") {
      if (pc.remoteDescription) await pc.addIceCandidate(new RTCIceCandidate(s.data.candidate)).catch(() => {});
      else pendingIce.current.set(`gv:${gid}`, [...(pendingIce.current.get(`gv:${gid}`) ?? []), s.data]);
    }
  }, []);

  const hostAudio = (on: boolean) => {
    const rs = (pcs.current.get("host")?.getReceivers() ?? []) as unknown as { track?: { kind: string; enabled: boolean } }[];
    rs.forEach((r) => r.track?.kind === "audio" && (r.track.enabled = on));
  };
  const leaveStageLocal = useCallback(() => {
    pcs.current.get("gpc")?.close();
    pcs.current.delete("gpc");
    camStream.current?.getTracks().forEach((t) => t.stop());
    camStream.current = null;
    hostMuted.current = false;
    selfMutedRef.current = false;
    setSelfMuted(false);
    stageSince.current = 0;
    setOnStage(false);
    hostAudio(true);
  }, []);
  // Accepted the host's invitation: send my camera and voice to the host, who shows us side by side.
  const goOnStage = useCallback(async () => {
    try {
      if (Platform.OS === "android") {
        const need = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, PermissionsAndroid.PERMISSIONS.CAMERA];
        const r = await PermissionsAndroid.requestMultiple(need);
        if (need.some((p) => r[p] !== "granted")) throw new Error("Allow camera and microphone to join the stage.");
      }
      await api(`/lives/${id}`, { token, body: { action: "accept" } });
      const cam = (await mediaDevices.getUserMedia({ audio: true, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } } })) as MediaStream;
      camStream.current = cam;
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      pcs.current.set("gpc", pc);
      cam.getTracks().forEach((t) => pc.addTrack(t, cam));
      pc.addEventListener("icecandidate", (e) => e.candidate && sendSig(null, { type: "g-ice", candidate: e.candidate.toJSON() }));
      const offer = await pc.createOffer({});
      await pc.setLocalDescription(offer);
      await sendSig(null, { type: "g-offer", sdp: offer.sdp });
      stageSince.current = Date.now();
      hostAudio(false); // the picture I receive already carries my own voice: don't echo it
      setOnStage(true);
    } catch (e) {
      setToast((e as Error).message);
      leaveStageLocal();
      void api(`/lives/${id}`, { token, body: { action: "unstage" } }).catch(() => {});
    }
  }, [id, token, sendSig, leaveStageLocal]);

  const exit = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/live");
  }, [router]);

  // A viewer whose picture stops (network blip, the host changed network) reconnects without pressing anything.
  useEffect(() => {
    if (host) return;
    return watchLink(
      () => pcs.current.get("host"),
      () => void connectViewer(),
    );
  }, [host, connectViewer]);
  // The host eases each viewer's picture down when that line struggles, and back up when it clears.
  useEffect(() => {
    if (!host) return;
    return adaptVideo(
      () => [...pcs.current.entries()].filter(([k]) => !k.startsWith("guest:")).map(([, p]) => p),
      (n) => Math.max(400_000, Math.min(2_000_000, Math.floor(4_000_000 / Math.max(1, n)))),
    );
  }, [host]);

  // start camera (host) or join (viewer)
  useEffect(() => {
    let dead = false;
    const peers = pcs.current;
    (async () => {
      try {
        if (host) {
          if (Platform.OS === "android") {
            const need = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, PermissionsAndroid.PERMISSIONS.CAMERA];
            const r = await PermissionsAndroid.requestMultiple(need);
            if (need.some((p) => r[p] !== "granted")) throw new Error("Allow camera and microphone access to go live.");
          }
          // Call audio mode first, microphone second: many Android phones silence a microphone that was opened before the mode changed.
          try {
            InCallManager.start({ media: "video" });
            InCallManager.setForceSpeakerphoneOn(true);
            InCallManager.setKeepScreenOn(true);
          } catch {}
          const s = (await mediaDevices.getUserMedia({ audio: true, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } } })) as MediaStream;
          if (dead) return s.getTracks().forEach((t) => t.stop());
          stream.current = s;
          setStreamUrl(s.toURL());
        } else {
          await api(`/lives/${id}`, { token, body: { action: "join" } });
        }
        try {
          InCallManager.start({ media: "video" });
          InCallManager.setForceSpeakerphoneOn(true);
          InCallManager.setKeepScreenOn(true);
        } catch {}
        const first = await api<State>(`/lives/${id}`, { token });
        if (first.iceServers) ice.current = first.iceServers;
        if (!host && !dead) await connectViewer();
      } catch (e) {
        if (!dead) setErr((e as Error).message);
      }
    })();
    return () => {
      dead = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      peers.forEach((p) => p.close());
      peers.clear();
      try {
        InCallManager.stop();
      } catch {}
      if (!host && !ending.current) void api(`/lives/${id}`, { token, body: { action: "leave" } }).catch(() => {});
    };
  }, [id, host, token, connectViewer]);

  // Viewer: while guests are on stage, keep asking the host for each guest's picture (a web host sends one combined picture and ignores this).
  const guestsKey = (info?.guests ?? []).map((g) => g.id).join(",");
  useEffect(() => {
    if (host) return;
    const ids = guestsKey ? guestsKey.split(",") : [];
    // forget guests who left, or all of them while I'm on stage myself
    for (const k of Object.keys(gvUrlsRef.current)) {
      if (onStage || !ids.includes(k)) {
        pcs.current.get(`gv:${k}`)?.close();
        pcs.current.delete(`gv:${k}`);
        const n = { ...gvUrlsRef.current };
        delete n[k];
        gvUrlsRef.current = n;
        setGvUrls(n);
      }
    }
    if (onStage || !ids.length) return;
    const tries: Record<string, number> = {};
    const attempt = (gid: string) => {
      if (gvUrlsRef.current[gid] || (tries[gid] = (tries[gid] ?? 0) + 1) > 9) return;
      void connectGv(gid);
    };
    ids.forEach((gid) => {
      if (!gvUrlsRef.current[gid]) attempt(gid);
    });
    const t = setInterval(() => ids.forEach(attempt), 3500);
    return () => clearInterval(t);
  }, [host, guestsKey, onStage, connectGv]);

  const music = (lprefs.liveMusic ? info?.music : null) ?? null;
  const musicKey = music ? `${music.id}:${music.startedAt}` : "";
  useEffect(() => {
    if (!music) {
      try {
        mPlayer.pause();
      } catch {}
      mKey.current = "";
      return;
    }
    if (mKey.current !== musicKey) {
      mKey.current = musicKey;
      mLoaded.current = false;
      mPlayer.replace({ uri: `${API_URL}/api/music/${music.id}/stream`, headers: { authorization: `Bearer ${token}` } });
    }
  }, [musicKey, music, mPlayer, token]);
  useEffect(() => {
    if (!music || !mStatus.isLoaded || mLoaded.current) return;
    mLoaded.current = true;
    mPlayer.loop = true;
    mPlayer.volume = host ? 0.6 : 0.7;
    const at = ((Date.now() + mSkew.current - music.startedAt) % music.durationMs) / 1000;
    void mPlayer.seekTo(Math.max(0, at)).then(() => mPlayer.play());
  }, [mStatus.isLoaded, musicKey, music, mPlayer, host]);

  // load my viewing preferences and the sound list once
  useEffect(() => {
    api<{ user: { settings?: Partial<LivePrefs> } }>("/me", { token })
      .then((r) => {
        const st = r.user.settings ?? {};
        const next = { ...lprefsRef.current };
        for (const k of Object.keys(next) as (keyof LivePrefs)[]) if (typeof st[k] === "boolean") next[k] = st[k] as boolean;
        lprefsRef.current = next;
        setLprefs(next);
      })
      .catch(() => {});
    api<{ sounds: Sound[] }>("/live-assets", { token })
      .then((r) => {
        soundsRef.current = r.sounds;
        setSounds(r.sounds);
      })
      .catch(() => {});
  }, [token]);
  const saveLprefs = (patch: Partial<LivePrefs>) => {
    const n = { ...lprefs, ...patch };
    lprefsRef.current = n;
    setLprefs(n);
    void api("/me", { token, method: "PATCH", body: { settings: patch } }).catch(() => {});
  };
  /** Plays one sound effect (a short audio file from the server), never two at once. */
  const playSound = useCallback(
    (idOrSlug: string, force = false) => {
      if (!force && !lprefsRef.current.liveSfx) return;
      if (Date.now() < sfxBusy.current) return;
      const snd = soundsRef.current.find((x) => x.id === idOrSlug || x.slug === idOrSlug);
      if (!snd) return;
      try {
        sfxBusy.current = Date.now() + 1200;
        const pl = createAudioPlayer({ uri: `${API_URL}/api/live-assets/${snd.id}/file`, headers: { authorization: `Bearer ${token}` } });
        pl.volume = sfxVolRef.current;
        pl.play();
        setTimeout(() => {
          try {
            pl.remove();
          } catch {}
        }, 6000);
      } catch {}
    },
    [token],
  );

  // poll room state and hand-shake messages (one check at a time)
  useEffect(() => {
    const t = setInterval(async () => {
      if (polling.current) return;
      polling.current = true;
      try {
        const st = await api<State>(`/lives/${id}?after=${lastChat.current}`, { token });
        if (st.ended) {
          if (st.kicked) Alert.alert("Removed from the live", "The host removed you from this live.");
          else if (!host && st.outro) Alert.alert("The live has ended", st.outro);
          exit();
          return;
        }
        if (st.music) mSkew.current = st.music.serverTime - Date.now();
        setInfo((old) => ({ ...(old ?? {}), ...st, chat: undefined }));
        const gl = st.guests ?? (st.guest ? [st.guest] : []);
        guestIds.current = new Set(gl.map((x) => x.id));
        if (host) {
          for (const gid of [...guestMs.current.keys()]) {
            if (guestIds.current.has(gid)) continue;
            guestMs.current.delete(gid);
            setGuestUrls((u) => {
              const n = { ...u };
              delete n[gid];
              return n;
            });
            pcs.current.forEach((pc, k) => {
              if (k === `guest:${gid}` || k.endsWith(`:${gid}`)) {
                pc.close();
                pcs.current.delete(k);
              }
            });
          }
        }
        if (!host && stageSince.current && Date.now() - stageSince.current > 4000 && !gl.some((x) => x.id === me?.id)) leaveStageLocal();
        if (st.chat?.length) {
          lastChat.current = st.chat[st.chat.length - 1].n;
          setChat((c) => {
            const seen = new Set(c.map((x) => x.n));
            return [...c, ...st.chat!.filter((x) => !seen.has(x.n))].slice(-120);
          });
          if (!firstPoll.current) {
            for (const c of st.chat) {
              if (c.kind === "sfx" && c.user !== me?.id) playSound(c.text);
              else if (c.kind === "gift") playSound(/^(heart|rose|diamond|crown)$/i.test(c.text) ? `gift-${c.text.toLowerCase()}` : "gift-premium");
              else if (c.kind === "follow" && host) playSound("follower");
            }
          }
          firstPoll.current = false;
          const gs = st.chat.filter((c) => c.kind === "gift");
          if (gs.length && lprefsRef.current.liveGiftAnim && !lprefsRef.current.liveSaver) setFloats((f) => [...f, ...gs.map((g) => ({ k: g.n, emoji: g.emoji ?? "🎁", who: g.name }))]);
        }
        const { signals } = await api<{ signals: Sig[] }>(`/lives/${id}/signal?after=${lastSig.current}`, { token });
        for (const s of signals) {
          if (s.n <= lastSig.current) continue;
          lastSig.current = s.n;
          if (host) await hostHandle(s);
          else {
            await viewerHandle(s);
            await stageHandle(s);
            await gvHandle(s);
          }
        }
      } catch {
        /* transient */
      } finally {
        polling.current = false;
      }
    }, 1000);
    return () => clearInterval(t);
  }, [id, host, token, hostHandle, viewerHandle, stageHandle, gvHandle, exit]);

  // other lives (to hop to) + follow state + coins
  useEffect(() => {
    const load = () =>
      api<{ lives: LiveItem[] }>("/lives", { token })
        .then((r) => setOthers(r.lives.filter((l) => l.id !== id)))
        .catch(() => {});
    const first = setTimeout(load, 0);
    const iv = setInterval(load, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
    };
  }, [id, token]);
  const hostUserId = info?.host?.id;
  useEffect(() => {
    if (host || !hostUserId) return;
    api<{ iFollow: boolean }>(`/users/${hostUserId}/profile`, { token })
      .then((r) => setFollowing(r.iFollow))
      .catch(() => {});
    api<Wallet>("/wallet", { token })
      .then((w) => setCoins(w.coins))
      .catch(() => {});
  }, [host, hostUserId, token]);
  useEffect(() => {
    if (!floats.length) return;
    const t = setTimeout(() => setFloats((f) => f.slice(1)), 2800);
    return () => clearTimeout(t);
  }, [floats]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  async function toggleFollow() {
    if (!hostUserId) return;
    try {
      await api(`/follow/${hostUserId}`, following ? { token, method: "DELETE" } : { token, method: "PUT", body: { liveId: id } });
      setFollowing(!following);
      setToast(following ? "Unfollowed" : `You're following ${info?.host?.name.split(" ")[0] ?? "them"} 🎉`);
    } catch (e) {
      setToast((e as Error).message);
    }
  }
  async function getCoins() {
    try {
      const r = await api<{ coins: number; claimed: number }>("/wallet/daily", { token, body: {} });
      setCoins(r.coins);
      setToast(r.claimed > 0 ? `+${r.claimed} coins claimed 🎉` : "You already claimed today's coins. Come back tomorrow.");
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  async function quickGift(giftId: string, cost = 0) {
    if (coins !== null && coins < cost) {
      setToast("Not enough coins. Tap 🪙 Get coins.");
      return;
    }
    if (!hostUserId) return;
    try {
      const r = await api<{ coins: number }>("/gifts", { token, body: { toUserId: hostUserId, gift: giftId, qty: 1, liveId: id } });
      setCoins(r.coins);
    } catch (e) {
      setToast((e as Error).message);
    }
  }
  async function say() {
    const t = text.trim();
    if (!t) return;
    setText("");
    await api(`/lives/${id}`, { token, body: { action: "chat", text: t } }).catch((e) => setErr((e as Error).message));
  }
  async function end() {
    ending.current = true;
    await api(`/lives/${id}`, { token, body: { action: "end" } }).catch(() => {});
    exit();
  }
  function hop(dir: 1 | -1) {
    if (host || !others.length) return;
    const next = dir === 1 ? others[0] : others[others.length - 1];
    router.replace({ pathname: "/live/[id]", params: { id: next.id, host: "0" } });
  }

  const hostName = info?.host?.name ?? "";
  return (
    <View style={{ flex: 1, backgroundColor: "#02021a" }}>
      {streamUrl && Object.keys(host ? guestUrls : gvUrls).length > 0 ? (
        <View style={{ position: "absolute", left: 8, right: 8, top: 120, height: "46%", flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {[{ url: streamUrl, mirror: host }, ...Object.values(host ? guestUrls : gvUrls).map((url) => ({ url, mirror: false }))].map((t, i, all) => (
            <View key={i} style={{ width: all.length === 4 ? "48.5%" : undefined, flex: all.length === 4 ? undefined : 1, height: all.length === 4 ? "48.5%" : "100%", borderRadius: 24, overflow: "hidden", backgroundColor: "#000" }}>
              <RTCView streamURL={t.url} mirror={t.mirror} style={{ flex: 1 }} objectFit="cover" />
            </View>
          ))}
        </View>
      ) : streamUrl ? (
        <RTCView streamURL={streamUrl} mirror={host} style={StyleSheet.absoluteFill} objectFit={(info?.guests ?? []).length > 0 && !host ? "contain" : "cover"} />
      ) : null}
      {!connected && !err ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
          <T style={{ color: "#fff" }}>Connecting to the live…</T>
        </View>
      ) : null}
      {err ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", padding: 24 }]}>
          <T style={{ color: "#ffb3bd", textAlign: "center" }}>{err}</T>
        </View>
      ) : null}

      <View style={{ position: "absolute", top: 44, left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "#16a34a" }}>
          <T heavy size={12} style={{ color: "#fff" }}>
            LIVE
          </T>
        </View>
        <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.5)" }}>
          <T size={12} style={{ color: "#fff" }}>
            👁 {info?.viewers ?? 0}
            {host && (info?.coins ?? 0) > 0 ? `  ·  💎 ${info?.coins}` : ""}
          </T>
        </View>
        {(info?.top?.length ?? 0) > 0 ? (
          <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.5)" }}>
            <T size={12} numberOfLines={1} style={{ color: "#fff" }}>
              {info!.top!.slice(0, 3).map((g, i) => `${["🥇", "🥈", "🥉"][i]} ${g.name.split(" ")[0]} 💎${g.coins}`).join("  ")}
            </T>
          </View>
        ) : null}
        {!host && hostName ? (
          <T semi size={13} numberOfLines={1} style={{ color: "#fff", flexShrink: 1 }}>
            {hostName}
          </T>
        ) : null}
        <View style={{ marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 8 }}>
          {!host && info?.host ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Report this live"
              onPress={() =>
                Alert.alert("Report this live", "What is wrong?", [
                  ...["Abuse", "Sexual content", "Violence", "Scam or spam", "Other"].map((reason) => ({ text: reason, onPress: () => void api(`/lives/${id}`, { token, body: { action: "report", reason } }).then(() => setToast("Thanks. We'll look into this live.")).catch((e) => setToast((e as Error).message)) })),
                  { text: "Cancel", style: "cancel" as const },
                ])
              }
              style={{ padding: 8, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.5)" }}
            >
              <T size={14}>🚩</T>
            </Pressable>
          ) : null}
          {!host && info?.host ? (
            <Pressable accessibilityRole="button" accessibilityState={{ selected: !!following }} onPress={toggleFollow} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: following ? "rgba(255,255,255,0.25)" : "#6f6cff" }}>
              <T heavy size={13} style={{ color: "#fff" }}>
                {following ? "Following ✓" : "+ Follow"}
              </T>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={host ? "End live" : "Leave live"} onPress={host ? end : exit} hitSlop={10} style={{ padding: 6, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.5)" }}>
            <X size={22} color="#fff" />
          </Pressable>
        </View>
      </View>

      {setSheet ? <LiveSettingsSheet host={host} hostId={info?.host?.id ?? ""} liveId={id} token={token} settings={info?.settings} prefs={lprefs} onPrefs={saveLprefs} volume={sfxVol} onVolume={(v) => { sfxVolRef.current = v; setSfxVol(v); }} sounds={sounds} onPlay={(sid) => playSound(sid, true)} onToast={setToast} onClose={() => setSetSheet(false)} /> : null}
      {host && musicPanel ? (
        <View style={{ position: "absolute", left: 12, right: 12, bottom: 90, maxHeight: "45%", padding: 12, borderRadius: 18, backgroundColor: "rgba(10,10,40,0.94)", gap: 6 }}>
          <T heavy style={{ color: "#fff" }}>🎵 Music for your live</T>
          <T size={12} style={{ color: "rgba(255,255,255,0.7)" }}>Everyone watching hears it, in step. It plays alongside your voice.</T>
          {music ? (
            <Pressable accessibilityRole="button" onPress={() => api(`/lives/${id}`, { token, body: { action: "music", trackId: null } }).catch(() => {})} style={{ paddingVertical: 8 }}>
              <T heavy style={{ color: "#ff9aa6" }}>⏹ Stop “{music.title}”</T>
            </Pressable>
          ) : null}
          {songs.length === 0 ? <T size={13} style={{ color: "rgba(255,255,255,0.7)" }}>No songs yet. Add some in Settings → Royal Radio.</T> : null}
          <FlatList
            data={songs}
            keyExtractor={(t) => t.id}
            renderItem={({ item: t }) => (
              <Pressable accessibilityRole="button" onPress={() => api(`/lives/${id}`, { token, body: { action: "music", trackId: t.id } }).then(() => setToast(`Playing ${t.title}`)).catch((e) => setToast((e as Error).message))} style={{ paddingVertical: 9 }}>
                <T style={{ color: "#fff" }} numberOfLines={1}>▶ {t.title}{t.artist ? ` · ${t.artist}` : ""}</T>
              </Pressable>
            )}
          />
        </View>
      ) : null}
      {music ? (
        <View style={{ position: "absolute", top: 130, left: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.5)" }}>
          <T size={12} style={{ color: "#fff" }}>🎵 {music.title}</T>
        </View>
      ) : null}
      {(host || info?.role === "mod") && people ? (
        <View style={{ position: "absolute", left: 12, right: 12, bottom: 90, maxHeight: "45%", padding: 12, borderRadius: 18, backgroundColor: "rgba(10,10,40,0.94)", gap: 8 }}>
          <T heavy style={{ color: "#fff" }}>Watching ({info?.viewers ?? 0})</T>
          {host && (info?.guests ?? []).map((g) => (
            <View key={g.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <T style={{ color: "#fff", flex: 1 }} numberOfLines={1}>🎤 On stage: {g.name}</T>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const on = !mutedGuests.includes(g.id);
                  setMutedGuests((m) => (on ? [...m, g.id] : m.filter((x) => x !== g.id)));
                  guestMs.current.get(g.id)?.getAudioTracks().forEach((t) => (t.enabled = !on));
                  void sendSig(g.id, { type: "g-mute", on });
                }}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)" }}
              >
                <T heavy size={12} style={{ color: "#fff" }}>{mutedGuests.includes(g.id) ? "Unmute" : "Mute"}</T>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => api(`/lives/${id}`, { token, body: { action: "unstage", userId: g.id } }).catch(() => {})} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)" }}>
                <T heavy size={12} style={{ color: "#fff" }}>Remove</T>
              </Pressable>
            </View>
          ))}
          {host && info?.visibility === "private" ? (
            <View style={{ gap: 6 }}>
              <T heavy size={13} style={{ color: "#fff" }}>🔒 Private live: invite people</T>
              {friends.length === 0 ? <T size={12} style={{ color: "rgba(255,255,255,0.7)" }}>Add friends first, then invite them here.</T> : null}
              {friends.map((f) => (
                <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <T style={{ color: "#fff", flex: 1 }} numberOfLines={1}>{f.displayName}</T>
                  <Pressable accessibilityRole="button" onPress={() => api(`/lives/${id}`, { token, body: { action: "invite_watch", userId: f.id } }).then(() => setToast(`Invited ${f.displayName.split(" ")[0]}`)).catch((e) => setToast((e as Error).message))} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "#6f6cff" }}>
                    <T heavy size={12} style={{ color: "#fff" }}>Invite</T>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          {(info?.viewerList ?? []).length === 0 ? <T size={13} style={{ color: "rgba(255,255,255,0.7)" }}>Nobody yet.</T> : null}
          {(info?.viewerList ?? []).map((v) => (
            <View key={v.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <T style={{ color: "#fff", flex: 1 }} numberOfLines={1}>
                {v.raised ? "✋ " : ""}
                {v.name}
                {v.mod ? "  · Mod" : ""}
                {v.muted ? "  · Muted" : ""}
              </T>
              {host && !(info?.guests ?? []).some((g) => g.id === v.id) ? (
                <Pressable accessibilityRole="button" onPress={() => {
                  api(`/lives/${id}`, { token, body: { action: "invite", userId: v.id } }).then(() => setToast(`Invited ${v.name.split(" ")[0]} on stage`)).catch((e: Error) => setToast(e.message));
                }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "#6f6cff" }}>
                  <T heavy size={12} style={{ color: "#fff" }}>Bring on stage</T>
                </Pressable>
              ) : null}
              {host ? (
                <Pressable accessibilityRole="button" onPress={() => api(`/lives/${id}`, { token, body: { action: "mod", userId: v.id, on: !v.mod } }).then(() => setToast(v.mod ? "No longer a moderator" : "Now a moderator")).catch((e: Error) => setToast(e.message))} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)" }}>
                  <T heavy size={12} style={{ color: "#fff" }}>{v.mod ? "Remove mod" : "Make mod"}</T>
                </Pressable>
              ) : null}
              {host || !v.mod ? (
                <Pressable accessibilityRole="button" onPress={() => api(`/lives/${id}`, { token, body: { action: "mutechat", userId: v.id, on: !v.muted } }).then(() => setToast(v.muted ? "They can chat again" : "Muted in the chat")).catch((e: Error) => setToast(e.message))} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)" }}>
                  <T heavy size={12} style={{ color: "#fff" }}>{v.muted ? "Allow chat" : "Mute chat"}</T>
                </Pressable>
              ) : null}
              {host || !v.mod ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  Alert.alert(`Remove ${v.name}?`, "They won't be able to rejoin this live.", [
                    { text: "Cancel", style: "cancel" },
                    { text: "Kick out", style: "destructive", onPress: () => void api(`/lives/${id}`, { token, body: { action: "kick", userId: v.id } }).then(() => setToast(`Removed ${v.name.split(" ")[0]}`)).catch((e) => setToast((e as Error).message)) },
                  ])
                }
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "#e5162f" }}
              >
                <T heavy size={12} style={{ color: "#fff" }}>Kick out</T>
              </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {!host && info?.invite && !onStage ? (
        <View style={{ position: "absolute", top: 150, left: 24, right: 24, padding: 16, borderRadius: 18, backgroundColor: "rgba(10,10,40,0.92)", gap: 10 }}>
          <T heavy style={{ color: "#fff", textAlign: "center" }}>
            {hostName.split(" ")[0]} invited you on stage 🎤
          </T>
          <View style={{ flexDirection: "row", gap: 10, justifyContent: "center" }}>
            <Pressable accessibilityRole="button" onPress={goOnStage} style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: "#6f6cff" }}>
              <T heavy style={{ color: "#fff" }}>Join</T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => api(`/lives/${id}`, { token, body: { action: "decline" } }).catch(() => {})} style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)" }}>
              <T heavy style={{ color: "#fff" }}>Not now</T>
            </Pressable>
          </View>
        </View>
      ) : null}
      {(info?.guests ?? []).length > 0 ? (
        <View style={{ position: "absolute", top: 92, left: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.5)" }}>
          <T size={12} style={{ color: "#fff" }}>🎤 {(info?.guests ?? []).map((g) => g.name.split(" ")[0]).join(", ")} on stage</T>
        </View>
      ) : null}
      {toast ? (
        <View style={{ position: "absolute", top: 100, alignSelf: "center", paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.7)" }}>
          <T style={{ color: "#fff" }}>{toast}</T>
        </View>
      ) : null}
      {floats.slice(0, 3).map((f, i) => (
        <View key={f.k} pointerEvents="none" style={{ position: "absolute", bottom: 320 + i * 30, alignSelf: "center", alignItems: "center" }}>
          <T size={64}>{f.emoji}</T>
          <T size={13} style={{ color: "#fff" }}>
            {f.who}
          </T>
        </View>
      ))}

      {!host && others.length > 0 ? (
        <View style={{ position: "absolute", right: 10, top: "38%", gap: 8, alignItems: "center" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous live" onPress={() => hop(-1)} style={{ padding: 8, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <ChevronUp size={24} color="#fff" />
          </Pressable>
          <T size={10} style={{ color: "#fff" }}>
            {others.length} more
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Next live" onPress={() => hop(1)} style={{ padding: 8, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <ChevronDown size={24} color="#fff" />
          </Pressable>
        </View>
      ) : null}

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingBottom: Math.max(insets.bottom, 40) + 14, paddingHorizontal: 12, gap: 8 }}>
        <FlatList
          data={lprefs.liveHideChat ? [] : chat.filter((c) => c.kind !== "sfx").slice(-5)}
          keyExtractor={(c) => String(c.n)}
          style={{ maxHeight: 150 }}
          scrollEnabled={false}
          renderItem={({ item: c }) => (
            <T size={14} style={{ color: c.kind === "gift" || c.kind === "follow" ? "#ffd36b" : "#fff", textShadowColor: "rgba(0,0,0,0.8)", textShadowRadius: 4, marginTop: 2 }}>
              {c.kind === "gift" ? `${c.emoji} ${c.name} sent ${c.qty && c.qty > 1 ? `${c.qty} × ` : "a "}${c.text}` : c.kind === "follow" ? `➕ ${c.name} followed the host` : c.kind === "join" ? `${c.name} joined` : `${c.name}: ${c.text}`}
            </T>
          )}
        />
        {!host ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-end", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <Coins size={14} color="#ffd36b" />
            <T size={13} style={{ color: "#ffd36b", marginRight: 4 }}>
              {coins ?? "…"}
            </T>
            {[
              ["heart", "💖", 5],
              ["rose", "🌹", 10],
              ["diamond", "💎", 100],
              ["crown", "👑", 200],
            ].map(([gid, emoji, cost]) => (
              <Pressable key={gid as string} accessibilityRole="button" accessibilityLabel={`Send ${gid} for ${cost} coins`} onPress={() => quickGift(gid as string, cost as number)} style={{ alignItems: "center", paddingHorizontal: 6, opacity: (coins ?? 0) < (cost as number) ? 0.7 : 1 }}>
                <T size={24}>{emoji as string}</T>
                <T size={10} style={{ color: "#ffd36b" }}>
                  {cost as number}
                </T>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel="Get coins" onPress={getCoins} style={{ alignItems: "center", paddingHorizontal: 6 }}>
              <T size={22}>🪙</T>
              <T size={10} style={{ color: "#ffe08a" }}>
                Get coins
              </T>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="More gifts" onPress={() => setGifts(true)} style={{ alignItems: "center", paddingHorizontal: 6 }}>
              <Gift size={22} color="#fff" />
              <T size={10} style={{ color: "#fff" }}>
                More
              </T>
            </Pressable>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {!host && info?.role === "mod" ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Viewers" onPress={() => { setPeople((p) => !p); setSetSheet(false); }} style={{ padding: 10, borderRadius: 24, backgroundColor: people ? "#6f6cff" : "rgba(0,0,0,0.55)" }}>
              <Users size={20} color="#fff" />
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Live settings" onPress={() => { setSetSheet((o) => !o); setMusicPanel(false); setPeople(false); }} style={{ padding: 10, borderRadius: 24, backgroundColor: setSheet ? "#6f6cff" : "rgba(0,0,0,0.55)" }}>
            <T size={18}>⚙</T>
          </Pressable>
          {host ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Music for the live" onPress={() => { setMusicPanel((o) => !o); setPeople(false); api<{ tracks: { id: string; title: string; artist: string }[] }>("/music", { token }).then((r) => setSongs(r.tracks)).catch(() => {}); }} style={{ padding: 10, borderRadius: 24, backgroundColor: music ? "#6f6cff" : "rgba(0,0,0,0.55)" }}>
                <T size={18}>🎵</T>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Viewers" onPress={() => { setPeople((p) => !p); setMusicPanel(false); if (host && info?.visibility === "private") api<{ friends: { id: string; displayName: string }[] }>("/friends", { token }).then((r) => setFriends(r.friends)).catch(() => {}); }} style={{ padding: 10, borderRadius: 24, backgroundColor: people ? "#6f6cff" : "rgba(0,0,0,0.55)" }}>
                <Users size={20} color="#fff" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={muted ? "Unmute" : "Mute"}
                onPress={() => {
                  stream.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
                  setMuted(!muted);
                }}
                style={{ padding: 10, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.55)" }}
              >
                {muted ? <MicOff size={20} color="#fff" /> : <Mic size={20} color="#fff" />}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={camOff ? "Camera on" : "Camera off"}
                onPress={() => {
                  stream.current?.getVideoTracks().forEach((t) => (t.enabled = camOff));
                  setCamOff(!camOff);
                }}
                style={{ padding: 10, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.55)" }}
              >
                {camOff ? <VideoOff size={20} color="#fff" /> : <Video size={20} color="#fff" />}
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={onStage ? "Leave the stage" : info?.raised ? "Lower hand" : "Ask to join the stage"}
              onPress={() => {
                if (onStage) {
                  leaveStageLocal();
                  void api(`/lives/${id}`, { token, body: { action: "unstage" } }).catch(() => {});
                } else {
                  const on = !info?.raised;
                  api(`/lives/${id}`, { token, body: { action: "raise", on } })
                    .then(() => setToast(on ? "Hand raised ✋ The host can bring you on stage" : "Hand lowered"))
                    .catch((e) => setToast((e as Error).message));
                }
              }}
              style={{ padding: 10, borderRadius: 24, backgroundColor: onStage || info?.raised ? "#6f6cff" : "rgba(0,0,0,0.55)" }}
            >
              {onStage ? <X size={20} color="#fff" /> : <Hand size={20} color="#fff" />}
            </Pressable>
          )}
          {!host && onStage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={selfMuted ? "Unmute my microphone" : "Mute my microphone"}
              onPress={() => {
                if (hostMuted.current) return setToast("The host muted you. Ask them to unmute you.");
                const on = !selfMuted;
                selfMutedRef.current = on;
                setSelfMuted(on);
                camStream.current?.getAudioTracks().forEach((t) => (t.enabled = !on));
              }}
              style={{ padding: 10, borderRadius: 24, backgroundColor: selfMuted ? "#e5162f" : "rgba(0,0,0,0.55)" }}
            >
              {selfMuted ? <MicOff size={20} color="#fff" /> : <Mic size={20} color="#fff" />}
            </Pressable>
          ) : null}
          {!host ? (
            <Pressable accessibilityRole="button" onPress={() => connectViewer()} style={{ paddingHorizontal: 12, paddingVertical: 10, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.55)" }}>
              <T size={12} style={{ color: "#fff" }}>
                Reconnect
              </T>
            </Pressable>
          ) : null}
          <TextInput accessibilityLabel="Say something" value={text} onChangeText={setText} onSubmitEditing={say} placeholder="Say something…" placeholderTextColor="rgba(255,255,255,0.6)" selectionColor={fixed.accent} maxLength={300} returnKeyType="send" style={[inputStyle(colors), { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", color: "#fff", borderRadius: 24 }]} />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={say} style={{ padding: 11, borderRadius: 24, backgroundColor: "#6f6cff" }}>
            <Send size={18} color="#fff" />
          </Pressable>
        </View>
      </View>
      {!host && hostUserId ? <GiftSheet visible={gifts} onClose={() => setGifts(false)} toUserId={hostUserId} toName={hostName} liveId={id} onSent={() => api<Wallet>("/wallet", { token }).then((w) => setCoins(w.coins)).catch(() => {})} /> : null}
    </View>
  );
}
