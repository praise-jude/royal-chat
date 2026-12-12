import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, View } from "react-native";
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from "lucide-react-native";
import { useCall } from "@/components/CallProvider";
import PeoplePicker from "@/components/PeoplePicker";
import { Avatar, Button, Header, IconButton, Row, Screen, T } from "@/components/ui";
import { api, avatarUrl, shortTime } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

type Item = { id: string; conversationId: string | null; video: boolean; at: string; secs: number; outcome: "answered" | "missed" | "declined"; outgoing: boolean; peer: { id: string; name: string; avatarV: number } };

/** Your real call history. Tap the phone or camera to call that person back. */
export default function Calls() {
  const { colors } = useTheme();
  const { token } = useSession();
  const calls = useCall();
  const [items, setItems] = useState<Item[] | null>(null);
  const [picking, setPicking] = useState<"video" | "voice" | null>(null);
  useFocusEffect(
    useCallback(() => {
      const load = () =>
        api<{ calls: Item[] }>("/calls/history", { token })
          .then((r) => setItems(r.calls))
          .catch(() => setItems((x) => x ?? []));
      load();
      const t = setInterval(load, 15000);
      return () => clearInterval(t);
    }, [token]),
  );
  const detail = (c: Item) => {
    const kind = c.video ? "video" : "voice";
    if (c.outcome === "missed") return c.outgoing ? `No answer (${kind})` : `Missed ${kind} call`;
    if (c.outcome === "declined") return c.outgoing ? `Declined (${kind})` : `You declined (${kind})`;
    return `${c.outgoing ? "Outgoing" : "Incoming"} ${kind} · ${Math.floor(c.secs / 60)}:${String(c.secs % 60).padStart(2, "0")}`;
  };
  return (
    <Screen>
      <Header title="Calls" />
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        <Button label="Video conference" disabled={!!calls?.inCall} onPress={() => setPicking("video")} style={{ flex: 1 }} />
        <Button label="Voice conference" kind="secondary" disabled={!!calls?.inCall} onPress={() => setPicking("voice")} style={{ flex: 1 }} />
      </View>
      {picking ? (
        <PeoplePicker
          title={picking === "video" ? "New video conference" : "New voice conference"}
          confirm="Call"
          max={5}
          onClose={() => setPicking(null)}
          onPick={(ids) => {
            const video = picking === "video";
            setPicking(null);
            void calls?.startConference(ids, video);
          }}
        />
      ) : null}
      <FlatList
        data={items ?? []}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={<T muted style={{ padding: 16 }}>{items === null ? "Loading…" : "No calls yet. Open a chat and tap the phone or video button to call someone."}</T>}
        renderItem={({ item: c }) => {
          const missed = c.outcome === "missed" && !c.outgoing;
          const Dir = missed ? PhoneMissed : c.outgoing ? PhoneOutgoing : PhoneIncoming;
          return (
            <Row>
              <Avatar initials={c.peer.name.slice(0, 2).toUpperCase()} size={46} photo={c.peer.avatarV ? { uri: avatarUrl(c.peer.id, c.peer.avatarV), token } : null} />
              <View style={{ flex: 1 }}>
                <T semi>{c.peer.name}</T>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Dir size={13} color={missed ? "#ff6b7a" : colors.muted} />
                  <T size={13} muted={!missed} style={missed ? { color: "#ff6b7a" } : undefined}>
                    {detail(c)} · {shortTime(c.at)}
                  </T>
                </View>
              </View>
              <IconButton label={`Call ${c.peer.name} back`} disabled={!c.conversationId || !!calls?.inCall} onPress={() => c.conversationId && void calls?.startCall(c.conversationId, c.video)}>
                {c.video ? <Video size={20} color={colors.muted} strokeWidth={1.8} /> : <Phone size={20} color={colors.muted} strokeWidth={1.8} />}
              </IconButton>
            </Row>
          );
        }}
      />
    </Screen>
  );
}
