import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { PermissionsAndroid, Platform, Pressable, ScrollView, Share, View } from "react-native";
import InCallManager from "react-native-incall-manager";
import { Link2, Mic, MicOff, PhoneOff, SwitchCamera, UserPlus, Video, VideoOff } from "lucide-react-native";
import { MediaStream, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, RTCView, mediaDevices } from "react-native-webrtc";
import { useCall } from "@/components/CallProvider";
import PeoplePicker from "@/components/PeoplePicker";
import { T } from "@/components/ui";
import { API_URL, api } from "@/lib/api";
import { adaptVideo } from "@/lib/rtc";
import { useSession } from "@/lib/session";

type Part = { id: string; name: string; joinedAt: number };
type Ice = { urls: string | string[]; username?: string; credential?: string }[];
type Sig = { n: number; from: string; data: { type: "offer" | "answer"; sdp: string } | { type: "ice"; candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null } } };
type Peer = { pc: RTCPeerConnection; pending: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }[]; since: number; up: boolean };

// Defined outside the screen so the video pictures aren't rebuilt (and flicker) every time the screen updates.
function Tile({ url, name, self, video, speaking }: { url: string | null; name: string; self?: boolean; video: boolean; speaking?: boolean }) {
  return (
    <View style={{ width: "48%", aspectRatio: 3 / 4, borderRadius: 18, overflow: "hidden", backgroundColor: "#0b0b22", alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: speaking ? "#3ddc84" : "transparent" }}>
      {url && video ? <RTCView streamURL={url} mirror={!!self} objectFit="cover" style={{ width: "100%", height: "100%" }} /> : <T size={40} style={{ color: "#fff" }}>{name.slice(0, 1).toUpperCase()}</T>}
      <View style={{ position: "absolute", left: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.55)" }}>
        <T size={12} style={{ color: "#fff" }}>{self ? "You" : name}</T>
      </View>
    </View>
  );
}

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
  const gone = useRef(0); // polls in a row that said I am no longer in the call
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const [speaker, setSpeaker] = useState(""); // who is talking right now
  const setInGroup = useCall()?.setInGroup;
  useEffect(() => {
    setInGroup?.(true);
    return () => setInGroup?.(false);
  }, [setInGroup]);
  const myId = me?.id ?? "";

  const send = useCallback((to: string, data: unknown) => api(`/group-calls/${id}/signal`, { token, body: { to, data } }).catch(() => {}), [id, token]);

  const makePeer = useCallback(
    (pid: string) => {
      const pc = new RTCPeerConnection({ iceServers: ice.current });
      const peer: Peer = { pc, pending: [], since: Date.now(), up: false };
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
        // Call mode first, then the microphone: the other order leaves some Android phones silent.
        try {
          InCallManager.start({ media: video ? "video" : "audio" });
          InCallManager.setForceSpeakerphoneOn(video);
          InCallManager.setKeepScreenOn(true);
        } catch {}
        local.current = (await mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } : false })) as MediaStream;
        setLocalUrl(local.current.toURL());
        const r = await api<{ iceServers: Ice; participants: Part[]; startedAt: number }>("/group-calls", { token, body: { conversationId: id, video } });
        ice.current = r.iceServers;
        startedAt.current = r.startedAt;
        myJoin.current = r.participants.find((p) => p.id === myId)?.joinedAt ?? Date.now();
        timer = setInterval(async () => {
          if (closed.current) return;
          try {
            const st = await api<{ active: boolean; participants?: Part[]; signals?: Sig[] }>(`/group-calls/${id}?after=${lastSig.current}`, { token });
            if (!st.active) {
              // The server dropped me (no connection for a while, or the phone slept): don't sit on a dead call.
              if (++gone.current >= 3) setErr("You were disconnected from the call.");
              return;
            }
            gone.current = 0;
            setParts(st.participants ?? []);
            const ids = new Set((st.participants ?? []).map((p) => p.id));
            // A link that broke (or never came up) is thrown away, and built again just below by whoever started it.
            for (const [pid, peer] of map) {
              const state = peer.pc.connectionState;
              if (state === "connected") {
                peer.up = true;
                peer.since = Date.now();
              } else if (state === "failed" || Date.now() - peer.since > (peer.up ? 8000 : 20000)) {
                const older = (st.participants ?? []).find((p) => p.id === pid);
                if (older && (older.joinedAt < myJoin.current || (older.joinedAt === myJoin.current && pid < myId))) {
                  peer.pc.close();
                  map.delete(pid);
                }
              }
            }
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

  // Highlight whoever is speaking: ask each connection how loud the incoming voice is and pick the loudest.
  useEffect(() => {
    const t = setInterval(async () => {
      let best = "";
      let top = 0.03;
      for (const [pid, peer] of peers.current) {
        const stats = (await peer.pc.getStats().catch(() => null)) as unknown as Map<string, { type: string; kind?: string; audioLevel?: number }> | null;
        stats?.forEach((r) => {
          if (r.type === "inbound-rtp" && r.kind === "audio" && (r.audioLevel ?? 0) > top) {
            top = r.audioLevel!;
            best = pid;
          }
        });
      }
      setSpeaker(best);
    }, 700);
    return () => clearInterval(t);
  }, []);

  // Everybody gets their own copy of my picture, so share the upload between them and ease off when the network struggles.
  useEffect(() => adaptVideo(() => [...peers.current.values()].map((p) => p.pc), (n) => Math.min(700_000, Math.floor(1_800_000 / n))), []);

  async function addPeople(ids: string[]) {
    setAdding(false);
    try {
      await api(`/group-calls/${id}/invite`, { token, body: { userIds: ids } });
      setNote("Ringing them now…");
    } catch (e) {
      setNote((e as Error).message);
    }
    setTimeout(() => setNote(""), 4000);
  }
  const shareLink = () => void Share.share({ message: `Join my Royal Chat call: ${API_URL}/call/${id}` }).catch(() => {});

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/chats"));
  const others = parts.filter((p) => p.id !== myId);
  const Round = ({ onPress, bg, label, children }: { onPress: () => void; bg?: string; label: string; children: React.ReactNode }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: bg ?? "rgba(255,255,255,0.18)" }}>
      {children}
    </Pressable>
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
            <Tile key={p.id} video={video} speaking={speaker === p.id} url={urls[p.id] ?? null} name={p.name + (states[p.id] && states[p.id] !== "connected" ? " · connecting…" : "")} />
          ))}
          <Tile video={video} url={localUrl} name="You" self />
        </ScrollView>
      )}
      {note ? <T size={13} style={{ color: "#fff", textAlign: "center", paddingHorizontal: 16 }}>{note}</T> : null}
      {adding ? <PeoplePicker title="Add people to this call" confirm="Ring them" max={5} exclude={parts.map((p) => p.id)} onPick={(ids) => void addPeople(ids)} onClose={() => setAdding(false)} /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10, paddingHorizontal: 8, paddingBottom: 54, paddingTop: 8 }}>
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
        <Round label="Add people" onPress={() => setAdding(true)}>
          <UserPlus size={22} color="#fff" />
        </Round>
        <Round label="Share call link" onPress={shareLink}>
          <Link2 size={22} color="#fff" />
        </Round>
        <Round label="Leave call" bg="#e5162f" onPress={leave}>
          <PhoneOff size={22} color="#fff" />
        </Round>
      </View>
    </View>
  );
}
