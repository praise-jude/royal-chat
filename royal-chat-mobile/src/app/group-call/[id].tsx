import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { PermissionsAndroid, Platform, Pressable, ScrollView, View } from "react-native";
import InCallManager from "react-native-incall-manager";
import { Mic, MicOff, PhoneOff, SwitchCamera, Video, VideoOff } from "lucide-react-native";
import { MediaStream, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, RTCView, mediaDevices } from "react-native-webrtc";
import { T } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

type Part = { id: string; name: string; joinedAt: number };
type Ice = { urls: string | string[]; username?: string; credential?: string }[];
type Sig = { n: number; from: string; data: { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null } } };
type Peer = { pc: RTCPeerConnection; pending: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }[] };

/** A group video or voice call: everyone is connected straight to everyone else (up to 6 people). */
export default function GroupCallScreen() {
  const { id, video: videoParam, title } = useLocalSearchParams<{ id: string; video?: string; title?: string }>();
  const video = videoParam !== "0";
  const router = useRouter();
  const { token, me } = useSession();
  const [parts, setParts] = useState<Part[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [states, setStates] = useState<Record<string, string>>({});
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(!video);
  const [err, setErr] = useState("");
  const [secs, setSecs] = useState(0);
  const local = useRef<MediaStream | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const ice = useRef<Ice>([{ urls: "stun:stun.l.google.com:19302" }]);
  const myJoin = useRef(0);
  const lastSig = useRef(0);
  const startedAt = useRef(0);
  const closed = useRef(false);
  const myId = me?.id ?? "";

  const send = useCallback((to: string, data: unknown) => api(`/group-calls/${id}/signal`, { token, body: { to, data } }).catch(() => {}), [id, token]);

  const makePeer = useCallback(
    (pid: string) => {
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      const peer: Peer = { pc, pending: [] };
      peers.current.set(pid, peer);
      local.current?.getTracks().forEach((t) => pc.addTrack(t, local.current!));
      pc.addEventListener("icecandidate", (e) => e.candidate && void send(pid, { type: "ice", candidate: e.candidate.toJSON() }));
      pc.addEventListener("track", (e) => {
        if (e.streams[0]) setUrls((u) => ({ ...u, [pid]: e.streams[0].toURL() }));
      });
      pc.addEventListener("connectionstatechange", () => setStates((s) => ({ ...s, [pid]: pc.connectionState })));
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
        await peer.pc.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: s.data.sdp }));
        for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        await send(s.from, { type: "answer", sdp: answer.sdp });
      } else if (s.data.type === "answer") {
        if (peer && peer.pc.signalingState === "have-local-offer") {
          await peer.pc.setRemoteDescription(new RTCSessionDescription({ type: "answer", sdp: s.data.sdp }));
          for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
      } else if (s.data.type === "ice") {
        if (peer?.pc.remoteDescription) await peer.pc.addIceCandidate(new RTCIceCandidate(s.data.candidate)).catch(() => {});
        else peer?.pending.push(s.data.candidate);
      }
    },
    [makePeer, send],
  );

  useEffect(() => {
    if (!myId) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const map = peers.current;
    (async () => {
      try {
        if (Platform.OS === "android") {
          const need = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, ...(video ? [PermissionsAndroid.PERMISSIONS.CAMERA] : [])];
          const r = await PermissionsAndroid.requestMultiple(need);
          if (need.some((p) => r[p] !== "granted")) throw new Error("Allow camera and microphone access to join the call.");
        }
        local.current = (await mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } : false })) as MediaStream;
        setLocalUrl(local.current.toURL());
        try {
          InCallManager.start({ media: video ? "video" : "audio" });
          InCallManager.setForceSpeakerphoneOn(video);
          InCallManager.setKeepScreenOn(true);
        } catch {}
        const r = await api<{ iceServers: Ice; participants: Part[]; startedAt: number }>("/group-calls", { token, body: { conversationId: id, video } });
        ice.current = r.iceServers;
        startedAt.current = r.startedAt;
        myJoin.current = r.participants.find((p) => p.id === myId)?.joinedAt ?? Date.now();
        timer = setInterval(async () => {
          if (closed.current) return;
          try {
            const st = await api<{ active: boolean; participants?: Part[]; signals?: Sig[] }>(`/group-calls/${id}?after=${lastSig.current}`, { token });
            if (!st.active) return;
            setParts(st.participants ?? []);
            const ids = new Set((st.participants ?? []).map((p) => p.id));
            for (const p of st.participants ?? []) {
              if (p.id === myId || map.has(p.id)) continue;
              if (p.joinedAt < myJoin.current || (p.joinedAt === myJoin.current && p.id < myId)) {
                const peer = makePeer(p.id);
                const offer = await peer.pc.createOffer({});
                await peer.pc.setLocalDescription(offer);
                await send(p.id, { type: "offer", sdp: offer.sdp });
              }
            }
            for (const [pid, peer] of map) {
              if (!ids.has(pid)) {
                peer.pc.close();
                map.delete(pid);
                setUrls((u) => {
                  const n = { ...u };
                  delete n[pid];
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
        setErr((e as Error).message);
      }
    })();
    return () => {
      closed.current = true;
      if (timer) clearInterval(timer);
      void api(`/group-calls/${id}`, { token, method: "DELETE" }).catch(() => {});
      map.forEach((p) => p.pc.close());
      map.clear();
      local.current?.getTracks().forEach((t) => t.stop());
      try {
        InCallManager.stop();
      } catch {}
    };
  }, [id, video, token, myId, makePeer, handleSignal, send]);

  useEffect(() => {
    const t = setInterval(() => setSecs(startedAt.current ? Math.floor((Date.now() - startedAt.current) / 1000) : 0), 1000);
    return () => clearInterval(t);
  }, []);

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/chats"));
  const others = parts.filter((p) => p.id !== myId);
  const Round = ({ onPress, bg, label, children }: { onPress: () => void; bg?: string; label: string; children: React.ReactNode }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: bg ?? "rgba(255,255,255,0.18)" }}>
      {children}
    </Pressable>
  );
  const Tile = ({ url, name, self }: { url: string | null; name: string; self?: boolean }) => (
    <View style={{ width: "48%", aspectRatio: 3 / 4, borderRadius: 18, overflow: "hidden", backgroundColor: "#0b0b22", alignItems: "center", justifyContent: "center" }}>
      {url && video ? <RTCView streamURL={url} mirror={!!self} objectFit="cover" style={{ width: "100%", height: "100%" }} /> : <T size={40}>{name.slice(0, 1).toUpperCase()}</T>}
      <View style={{ position: "absolute", left: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.55)" }}>
        <T size={12} style={{ color: "#fff" }}>{self ? "You" : name}</T>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#02021a", paddingTop: 44 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10 }}>
        <T heavy numberOfLines={1} style={{ color: "#fff", flex: 1 }}>{title ?? "Group call"}</T>
        <T style={{ color: "#fff" }}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</T>
        <T size={12} style={{ color: "#fff" }}>{parts.length} in call</T>
      </View>
      {err ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <T style={{ color: "#ffb3bd", textAlign: "center" }}>{err}</T>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 10, justifyContent: "center" }}>
          {others.length === 0 ? <T muted style={{ color: "#fff", padding: 20 }}>Waiting for others to join…</T> : null}
          {others.map((p) => (
            <Tile key={p.id} url={urls[p.id] ?? null} name={p.name + (states[p.id] && states[p.id] !== "connected" ? " · connecting…" : "")} />
          ))}
          <Tile url={localUrl} name="You" self />
        </ScrollView>
      )}
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 14, paddingBottom: 54, paddingTop: 8 }}>
        <Round label={muted ? "Unmute" : "Mute"} onPress={() => { local.current?.getAudioTracks().forEach((t) => (t.enabled = muted)); setMuted(!muted); }}>
          {muted ? <MicOff size={22} color="#fff" /> : <Mic size={22} color="#fff" />}
        </Round>
        {video ? (
          <>
            <Round label={camOff ? "Camera on" : "Camera off"} onPress={() => { local.current?.getVideoTracks().forEach((t) => (t.enabled = camOff)); setCamOff(!camOff); }}>
              {camOff ? <VideoOff size={22} color="#fff" /> : <Video size={22} color="#fff" />}
            </Round>
            <Round label="Flip camera" onPress={() => local.current?.getVideoTracks().forEach((t) => (t as unknown as { _switchCamera?: () => void })._switchCamera?.())}>
              <SwitchCamera size={22} color="#fff" />
            </Round>
          </>
        ) : null}
        <Round label="Leave call" bg="#e5162f" onPress={leave}>
          <PhoneOff size={22} color="#fff" />
        </Round>
      </View>
    </View>
  );
}
