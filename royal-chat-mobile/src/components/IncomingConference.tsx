import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Vibration, View } from "react-native";
import InCallManager from "react-native-incall-manager";
import { Phone, PhoneOff, Video } from "lucide-react-native";
import { T } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

type Ring = { id: string; title: string; by: string; video: boolean; count: number };

/** The ringing screen for a group or conference call: rings until you answer, decline, or the caller's ring times out. */
export default function IncomingConference() {
  const { token } = useSession();
  const [ring, setRing] = useState<Ring | null>(null);
  useEffect(() => {
    if (!token) return;
    const check = () => api<{ calls: Ring[] }>("/group-calls/ring", { token }).then((r) => setRing(r.calls[0] ?? null)).catch(() => {});
    const t0 = setTimeout(check, 0);
    const iv = setInterval(check, 3000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, [token]);
  const id = ring?.id;
  useEffect(() => {
    if (!id) return;
    try {
      InCallManager.startRingtone("_DEFAULT_", [0, 500, 300, 500, 1500], "playback", 0);
    } catch {}
    return () => {
      try {
        InCallManager.stopRingtone();
        Vibration.cancel();
      } catch {}
    };
  }, [id]);
  if (!ring || !token) return null;
  const answer = () => {
    const c = ring;
    setRing(null);
    router.push({ pathname: "/group-call/[id]", params: { id: c.id, video: c.video ? "1" : "0", title: c.title } });
  };
  const decline = () => {
    void api(`/group-calls/${ring.id}/decline`, { token, body: {} }).catch(() => {});
    setRing(null);
  };
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#070b24", alignItems: "center", justifyContent: "center", gap: 10, padding: 24, zIndex: 110 }]}>
      <T size={56}>👥</T>
      <T heavy size={26} style={{ color: "#fff", textAlign: "center" }}>{ring.title}</T>
      <T style={{ color: "#fff", textAlign: "center" }}>
        {ring.by} is calling · group {ring.video ? "video" : "voice"} call{ring.count > 0 ? ` · ${ring.count} already in` : ""}
      </T>
      <View style={{ flexDirection: "row", gap: 48, marginTop: 40 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Decline" onPress={decline} style={{ width: 66, height: 66, borderRadius: 33, alignItems: "center", justifyContent: "center", backgroundColor: "#e5384f" }}>
          <PhoneOff size={26} color="#fff" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Answer" onPress={answer} style={{ width: 66, height: 66, borderRadius: 33, alignItems: "center", justifyContent: "center", backgroundColor: "#1fb26b" }}>
          {ring.video ? <Video size={26} color="#fff" /> : <Phone size={26} color="#fff" />}
        </Pressable>
      </View>
    </View>
  );
}
