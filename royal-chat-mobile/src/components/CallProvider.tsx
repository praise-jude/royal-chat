import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PermissionsAndroid, Platform, Pressable, StyleSheet, Vibration, View } from "react-native";
import InCallManager from "react-native-incall-manager";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Volume2, VolumeX } from "lucide-react-native";
import { MediaStream, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, RTCView, mediaDevices } from "react-native-webrtc";
import { T } from "@/components/ui";
import { api } from "@/lib/api";
import { adaptVideo, watchLink } from "@/lib/rtc";
import { useSession } from "@/lib/session";
import { router } from "expo-router";
import { UserPlus } from "lucide-react-native";
import IncomingConference from "@/components/IncomingConference";
import PeoplePicker from "@/components/PeoplePicker";

type CallView = { id: string; conversationId: string; video: boolean; state: "ringing" | "active" | "ended"; incoming: boolean; peerName: string; answeredAt: number | null; peerId?: string };
type Poll = { call: CallView | null; iceServers?: { urls: string | string[]; username?: string; credential?: string }[] };
type Signal = { n: number; data: { type: "upgrade"; room: string; title: string; video: boolean } | { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null } } };

const openConference = (id: string, video: boolean, title: string) => router.push({ pathname: "/group-call/[id]", params: { id, video: video ? "1" : "0", title } });

const Ctx = createContext<{ startCall: (conversationId: string, video: boolean) => Promise<void>; inCall: boolean; setInGroup: (on: boolean) => void; startConference: (userIds: string[], video: boolean) => Promise<void> } | null>(null);
export const useCall = () => useContext(Ctx);

/** One-to-one voice/video calls (WebRTC). Signaling via the server; media flows phone-to-phone (or via TURN when configured). */
export default function CallProvider({ children }: { children: ReactNode }) {
  const { token } = useSession();
  const [call, setCall] = useState<CallView | null>(null);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [remoteUrl, setRemoteUrl] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);
  const [speaker, setSpeaker] = useState(false);
  const [inGroup, setInGroup] = useState(false); // the group call screen is open
  const [adding, setAdding] = useState(false);
  const pc = useRef<RTCPeerConnection | null>(null);
  const local = useRef<MediaStream | null>(null);
  const setupId = useRef<string | null>(null);
  const setupAt = useRef(0);
  const lastSig = useRef(0);
  const ice = useRef<Poll["iceServers"]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const pendingIce = useRef<Signal["data"][]>([]);
  const linkStop = useRef<(() => void) | null>(null);
  const busy = useRef(false);
  const answering = useRef(false);
  const again = useRef(false);
  const refreshRef = useRef<() => void>(() => {});

  const teardown = useCallback(() => {
    linkStop.current?.();
    linkStop.current = null;
    pc.current?.close();
    pc.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    try {
      InCallManager.stop();
    } catch {}
    setSpeaker(false);
    setupId.current = null;
    lastSig.current = 0;
    pendingIce.current = [];
    setLocalUrl(null);
    setRemoteUrl(null);
    setMuted(false);
    setCamOff(false);
    setSecs(0);
    setAdding(false);
  }, []);

  const send = useCallback((id: string, data: unknown) => api(`/calls/${id}/signal`, { token, body: { data } }).catch(() => {}), [token]);

  const setup = useCallback(
    async (c: { id: string; video: boolean }, caller: boolean) => {
      setupId.current = c.id;
      setupAt.current = Date.now();
      try {
        if (Platform.OS === "android") {
          const need = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, ...(c.video ? [PermissionsAndroid.PERMISSIONS.CAMERA] : [])];
          const r = await PermissionsAndroid.requestMultiple(need);
          if (need.some((p) => r[p] !== "granted")) throw new Error("denied");
        }
        // Put the phone into "call mode" BEFORE the microphone is opened. On many Android phones (Xiaomi especially) a microphone opened
        // first goes silent when the call mode starts afterwards, which is exactly "they can hear me but I can't hear them" from the other side.
        try {
          InCallManager.start({ media: c.video ? "video" : "audio" });
          InCallManager.setForceSpeakerphoneOn(c.video);
          InCallManager.setKeepScreenOn(true);
        } catch {}
        local.current = (await mediaDevices.getUserMedia({ audio: true, video: c.video ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } } : false })) as MediaStream;
      } catch {
        setError(c.video ? "Allow camera and microphone access to make video calls." : "Allow microphone access to make calls.");
        await api(`/calls/${c.id}`, { token, body: { action: caller ? "end" : "decline" } }).catch(() => {});
        teardown();
        return;
      }
      local.current.getAudioTracks().forEach((t) => (t.enabled = true)); // the microphone must be live
      setSpeaker(c.video);
      setLocalUrl(local.current.toURL());
      const conn = new RTCPeerConnection({ iceServers: ice.current });
      pc.current = conn;
      local.current.getTracks().forEach((t) => conn.addTrack(t, local.current!));
      conn.addEventListener("icecandidate", (e) => e.candidate && send(c.id, { type: "ice", candidate: e.candidate.toJSON() }));
      conn.addEventListener("track", (e) => {
        if (e.streams[0]) setRemoteUrl(e.streams[0].toURL());
      });
      // If the link drops (Wi-Fi to mobile data, a weak signal), the caller sets it up again and keeps trying until it works.
      if (caller) {
        linkStop.current?.();
        linkStop.current = watchLink(
          () => pc.current,
          () => {
            if (!conn.remoteDescription && conn.signalingState === "have-local-offer") return; // still ringing
            if (conn.signalingState === "have-local-offer") return void send(c.id, { type: "offer", sdp: conn.localDescription!.sdp }); // the last offer never got an answer
            conn
              .createOffer({ iceRestart: true })
              .then(async (o) => {
                await conn.setLocalDescription(o);
                await send(c.id, { type: "offer", sdp: o.sdp });
              })
              .catch(() => {});
          },
        );
      }
      if (caller) {
        const offer = await conn.createOffer({});
        await conn.setLocalDescription(offer);
        await send(c.id, { type: "offer", sdp: offer.sdp });
      }
      refreshRef.current();
    },
    [send, teardown, token],
  );

  const flushIce = useCallback(async () => {
    const conn = pc.current;
    if (!conn) return;
    for (const d of pendingIce.current.splice(0)) if (d.type === "ice") await conn.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(() => {});
  }, []);

  const handleSignal = useCallback(
    async (id: string, s: Signal) => {
      const conn = pc.current;
      if (!conn) return;
      const d = s.data;
      if (d.type === "upgrade") {
        // The other person added someone: move from this call into the conference. Free the microphone and camera first.
        await api(`/calls/${id}`, { token, body: { action: "end" } }).catch(() => {});
        teardown();
        setCall(null);
        openConference(d.room, d.video, d.title);
      } else if (d.type === "offer") {
        await conn.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: d.sdp }));
        await flushIce();
        const answer = await conn.createAnswer();
        await conn.setLocalDescription(answer);
        await send(id, { type: "answer", sdp: answer.sdp });
      } else if (d.type === "answer") {
        if (conn.signalingState === "have-local-offer") await conn.setRemoteDescription(new RTCSessionDescription({ type: "answer", sdp: d.sdp }));
        await flushIce();
      } else if (d.type === "ice") {
        if (conn.remoteDescription) await conn.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(() => {});
        else pendingIce.current.push(d);
      }
    },
    [flushIce, send, teardown, token],
  );

  const refresh = useCallback(async () => {
    if (!token) return;
    // If a check is already running, run again right after it instead of dropping this one.
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      const sid = setupId.current;
      const [r, sg] = await Promise.all([api<Poll>("/calls", { token }), sid ? api<{ signals: Signal[] }>(`/calls/${sid}/signal?after=${lastSig.current}`, { token }).catch(() => null) : Promise.resolve(null)]);
      if (r.iceServers) ice.current = r.iceServers;
      setCall(r.call);
      const c = r.call;
      if (!c || c.state === "ended") {
        if (setupId.current) teardown();
        return;
      }
      if (sg && sid === c.id && setupId.current === c.id && pc.current) {
        for (const s of sg.signals) {
          lastSig.current = s.n;
          await handleSignal(c.id, s);
        }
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
  }, [handleSignal, teardown, token]);
  useEffect(() => {
    refreshRef.current = () => void refresh();
  }, [refresh]);
  // Safety net for the hand-shake: if the other person's reply (the answer, or the offer when I'm answering) still hasn't been applied a few
  // seconds after setup, ask the server for the whole conversation again and apply what's missing. A single missed message would otherwise
  // leave one side hearing nothing.
  useEffect(() => {
    const t = setInterval(async () => {
      const conn = pc.current;
      const sid = setupId.current;
      if (!conn || !sid || Date.now() - setupAt.current < 3000) return;
      const needAnswer = conn.signalingState === "have-local-offer";
      const needOffer = !conn.remoteDescription && conn.signalingState === "stable";
      if (!needAnswer && !needOffer) return;
      const r = await api<{ signals: Signal[] }>(`/calls/${sid}/signal?after=0`, { token }).catch(() => null);
      for (const sg of r?.signals ?? []) {
        if ((needAnswer && sg.data.type === "answer") || (needOffer && sg.data.type === "offer")) await handleSignal(sid, sg).catch(() => {});
      }
    }, 2000);
    return () => clearInterval(t);
  }, [handleSignal, token]);

  // Ease the picture down when the network struggles, so it keeps moving instead of freezing.
  useEffect(() => adaptVideo(() => (pc.current ? [pc.current] : []), () => 1_800_000), []);

  // Ringtone: a ring (and vibration) for the person being called, a ringback tone for the caller.
  const isRinging = call?.state === "ringing";
  const isIncoming = !!call?.incoming;
  useEffect(() => {
    if (!isRinging) return;
    try {
      if (isIncoming) {
        InCallManager.startRingtone("_DEFAULT_", [0, 500, 300, 500, 1500], "playback", 0);
      } else InCallManager.startRingback("_DTMF_");
    } catch {}
    return () => {
      try {
        InCallManager.stopRingtone();
        InCallManager.stopRingback();
        Vibration.cancel();
      } catch {}
    };
  }, [isRinging, isIncoming]);

  const live = !!call && call.state !== "ended";
  useEffect(() => {
    if (!token) return;
    const first = setTimeout(refresh, 0);
    const t = setInterval(refresh, live ? 500 : 2500);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [live, refresh, token]);

  useEffect(() => {
    if (call?.state !== "active" || !call.answeredAt) return;
    const t = setInterval(() => setSecs(Math.round((Date.now() - call.answeredAt!) / 1000)), 1000);
    return () => clearInterval(t);
  }, [call?.state, call?.answeredAt]);

  const startCall = useCallback(
    async (conversationId: string, video: boolean) => {
      if (live) return;
      setError("");
      try {
        const r = await api<{ id: string; iceServers: Poll["iceServers"] }>("/calls", { token, body: { conversationId, video } });
        ice.current = r.iceServers;
        void setup({ id: r.id, video }, true);
        await refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [live, refresh, setup, token],
  );

  async function answer() {
    if (!call || answering.current) return;
    answering.current = true;
    try {
      // Open the microphone while the server is told we picked up, so answering is quick.
      const [ok] = await Promise.all([
        api(`/calls/${call.id}`, { token, body: { action: "accept" } }).then(() => true, () => false),
        setup(call, false).catch(() => {}),
      ]);
      if (!ok) {
        teardown();
        setError("This call was already answered or ended (maybe on your other device, or the caller hung up).");
      }
      await refresh();
    } finally {
      answering.current = false;
    }
  }
  async function hangUp(action: "decline" | "end") {
    if (!call) return;
    await api(`/calls/${call.id}`, { token, body: { action } }).catch(() => {});
    teardown();
    await refresh();
  }

  const startConference = useCallback(
    async (userIds: string[], video: boolean) => {
      if (live || inGroup) return;
      setError("");
      try {
        const r = await api<{ id: string; title: string; video: boolean }>("/group-calls", { token, body: { userIds, video } });
        openConference(r.id, r.video, r.title);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [inGroup, live, token],
  );
  // Adding someone to a one-to-one call turns it into a conference that the other person moves into as well.
  async function upgradeCall(ids: string[]) {
    setAdding(false);
    if (!call?.peerId) return;
    const current = call;
    try {
      const r = await api<{ id: string; title: string; video: boolean }>("/group-calls", { token, body: { userIds: [current.peerId, ...ids], video: current.video } });
      await send(current.id, { type: "upgrade", room: r.id, title: r.title, video: r.video });
      await new Promise((done) => setTimeout(done, 1500)); // give the other side a moment to read the message
      await api(`/calls/${current.id}`, { token, body: { action: "end" } }).catch(() => {});
      teardown();
      setCall(null);
      openConference(r.id, r.video, r.title);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const value = useMemo(() => ({ startCall, inCall: live || inGroup, setInGroup, startConference }), [startCall, live, inGroup, startConference]);
  const ringing = call?.state === "ringing";
  const label = !call ? "" : call.state === "active" ? (remoteUrl ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : "Connecting…") : call.incoming ? `Incoming ${call.video ? "video" : "voice"} call` : "Calling…";
  const Round = ({ onPress, bg, label: l, children }: { onPress: () => void; bg?: string; label: string; children: ReactNode }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={l} onPress={onPress} style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: bg ?? "rgba(255,255,255,0.2)" }}>
      {children}
    </Pressable>
  );
  return (
    <Ctx.Provider value={value}>
      {children}
      {error && !live ? (
        <Pressable onPress={() => setError("")} style={{ position: "absolute", bottom: 40, left: 20, right: 20, padding: 12, borderRadius: 12, backgroundColor: "#3a1620" }}>
          <T style={{ color: "#ffb3bd" }}>{error}</T>
        </Pressable>
      ) : null}
      {live && call ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "#070b24", alignItems: "center", justifyContent: "center", zIndex: 100 }]}>
          {call.video && remoteUrl ? <RTCView streamURL={remoteUrl} style={StyleSheet.absoluteFill} objectFit="cover" /> : null}
          <View style={{ position: "absolute", top: 110, alignItems: "center", gap: 6 }}>
            <T heavy size={26} style={{ color: "#fff" }}>
              {call.peerName}
            </T>
            <T style={{ color: "#fff" }}>{label}</T>
          </View>
          {call.video && localUrl ? (
            <RTCView streamURL={localUrl} mirror style={{ position: "absolute", right: 16, bottom: 150, width: 110, height: 150, borderRadius: 16, overflow: "hidden" }} objectFit="cover" zOrder={1} />
          ) : null}
          <View style={{ position: "absolute", bottom: 50, flexDirection: "row", gap: 14 }}>
            {ringing && call.incoming ? (
              <>
                <Round label="Decline" bg="#e5384f" onPress={() => hangUp("decline")}>
                  <PhoneOff size={26} color="#fff" />
                </Round>
                <Round label="Answer" bg="#1fb26b" onPress={answer}>
                  {call.video ? <Video size={26} color="#fff" /> : <Phone size={26} color="#fff" />}
                </Round>
              </>
            ) : (
              <>
                <Round
                  label={muted ? "Unmute" : "Mute"}
                  onPress={() => {
                    local.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
                    setMuted(!muted);
                  }}
                >
                  {muted ? <MicOff size={24} color="#fff" /> : <Mic size={24} color="#fff" />}
                </Round>
                {call.video ? (
                  <Round
                    label={camOff ? "Camera on" : "Camera off"}
                    onPress={() => {
                      local.current?.getVideoTracks().forEach((t) => (t.enabled = camOff));
                      setCamOff(!camOff);
                    }}
                  >
                    {camOff ? <VideoOff size={24} color="#fff" /> : <Video size={24} color="#fff" />}
                  </Round>
                ) : null}
                <Round
                  label={speaker ? "Speaker off" : "Speaker on"}
                  onPress={() => {
                    try {
                      InCallManager.setForceSpeakerphoneOn(!speaker);
                    } catch {}
                    setSpeaker(!speaker);
                  }}
                >
                  {speaker ? <Volume2 size={24} color="#fff" /> : <VolumeX size={24} color="#fff" />}
                </Round>
                {call.state === "active" && call.peerId ? (
                  <Round label="Add people" onPress={() => setAdding(true)}>
                    <UserPlus size={24} color="#fff" />
                  </Round>
                ) : null}
                <Round label="End call" bg="#e5384f" onPress={() => hangUp("end")}>
                  <PhoneOff size={26} color="#fff" />
                </Round>
              </>
            )}
          </View>
        </View>
      ) : null}
      {adding && live && call ? <PeoplePicker title="Add people to this call" confirm="Ring them" max={4} exclude={call.peerId ? [call.peerId] : []} onPick={(ids) => void upgradeCall(ids)} onClose={() => setAdding(false)} /> : null}
      {!live && !inGroup ? <IncomingConference /> : null}
    </Ctx.Provider>
  );
}
