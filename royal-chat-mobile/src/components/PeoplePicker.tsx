import { useEffect, useState } from "react";
import { FlatList, Modal, Pressable, TextInput, View } from "react-native";
import { X } from "lucide-react-native";
import { Avatar, Button, T } from "@/components/ui";
import { api, avatarUrl } from "@/lib/api";
import { useSession } from "@/lib/session";

type Person = { id: string; displayName: string; avatarV?: number };

/** Pick people to call: your friends and the people you already chat with. */
export default function PeoplePicker({ title, confirm, max, exclude = [], onPick, onClose }: { title: string; confirm: string; max: number; exclude?: string[]; onPick: (ids: string[]) => void; onClose: () => void }) {
  const { token } = useSession();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => {
    Promise.all([
      api<{ friends: Person[] }>("/friends", { token }).then((r) => r.friends).catch(() => [] as Person[]),
      api<{ conversations: { kind: string; other: Person }[] }>("/conversations", { token })
        .then((r) => r.conversations.filter((c) => c.kind === "direct").map((c) => c.other))
        .catch(() => [] as Person[]),
    ]).then(([a, b]) => {
      const all = new Map<string, Person>();
      for (const p of [...a, ...b]) all.set(p.id, p);
      setPeople([...all.values()].sort((x, y) => x.displayName.localeCompare(y.displayName)));
    });
  }, [token]);
  const list = (people ?? []).filter((p) => !exclude.includes(p.id) && p.displayName.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(2,2,20,0.7)" }}>
        <View style={{ maxHeight: "80%", backgroundColor: "#0e1035", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 36, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T heavy style={{ color: "#fff", flex: 1 }}>{title}</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
              <X size={20} color="#fff" />
            </Pressable>
          </View>
          <TextInput value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor="#8a8fbf" style={{ color: "#fff", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }} />
          <FlatList
            data={list}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<T style={{ color: "#fff", paddingVertical: 12 }}>{people === null ? "Loading…" : "Nobody to add yet. Add friends or start a chat with someone first."}</T>}
            renderItem={({ item: p }) => {
              const on = chosen.includes(p.id);
              return (
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setChosen((c) => (on ? c.filter((x) => x !== p.id) : c.length < max ? [...c, p.id] : c))} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 }}>
                  <Avatar initials={p.displayName.slice(0, 2).toUpperCase()} size={40} photo={p.avatarV ? { uri: avatarUrl(p.id, p.avatarV), token } : null} />
                  <T style={{ color: "#fff", flex: 1 }}>{p.displayName}</T>
                  <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? "#3ddc84" : "rgba(255,255,255,0.15)" }}>
                    <T size={13} style={{ color: "#03210f" }}>{on ? "✓" : ""}</T>
                  </View>
                </Pressable>
              );
            }}
          />
          <Button label={chosen.length ? `${confirm} (${chosen.length})` : confirm} disabled={!chosen.length} onPress={() => onPick(chosen)} />
        </View>
      </View>
    </Modal>
  );
}
