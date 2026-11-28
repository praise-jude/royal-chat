import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, TextInput, View } from "react-native";
import { Pin, Search, Sparkles, SquarePen } from "lucide-react-native";
import { Avatar, Grad, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { useChats } from "@/lib/chats";
import { fixed, useTheme } from "@/lib/theme";

export default function Chats() {
  const router = useRouter();
  const { colors } = useTheme();
  const { chats, togglePin } = useChats();
  const [query, setQuery] = useState("");

  // Pinned chats float to the top; otherwise keep the stored order.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? chats.filter((c) => c.contact.name.toLowerCase().includes(q)) : chats;
    return [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  }, [chats, query]);

  return (
    <Screen>
      <Header
        title="Chats"
        right={
          <>
            <IconButton label="Royal AI" onPress={() => router.push("/ai")}>
              <Sparkles size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
            <IconButton label="New chat" onPress={() => router.push("/new-chat")}>
              <SquarePen size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
          </>
        }
      />
      <View style={{ paddingHorizontal: 12, paddingVertical: 10, justifyContent: "center" }}>
        <Search size={16} color={colors.muted} style={{ position: "absolute", left: 28, zIndex: 1 }} />
        <TextInput
          accessibilityLabel="Search chats"
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={colors.muted}
          selectionColor={fixed.accent}
          style={[inputStyle(colors), { paddingLeft: 38 }]}
        />
      </View>
      <FlatList
        data={visible}
        keyExtractor={(c) => c.contact.id}
        ListEmptyComponent={
          <T muted style={{ padding: 16 }}>
            No chats match “{query}”.
          </T>
        }
        renderItem={({ item: c }) => (
          <Row
            onPress={() => router.push(`/chat/${c.contact.id}`)}
            onLongPress={() =>
              Alert.alert(c.contact.name, undefined, [
                { text: c.pinned ? "Unpin chat" : "Pin chat", onPress: () => togglePin(c.contact.id) },
                { text: "Cancel", style: "cancel" },
              ])
            }
          >
            <Avatar initials={c.contact.initials} tone={c.contact.tone} size={48} online={c.online} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
                  <T semi numberOfLines={1} style={{ flexShrink: 1 }}>
                    {c.contact.name}
                  </T>
                  {c.pinned ? <Pin size={12} color={colors.muted} /> : null}
                </View>
                <T muted size={11}>
                  {c.time}
                </T>
              </View>
              <T muted size={13} numberOfLines={1}>
                {c.typing ? "typing…" : c.preview}
              </T>
            </View>
            {c.unread ? (
              <Grad style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: "center", justifyContent: "center" }}>
                <T heavy size={11} style={{ color: fixed.onAccent }}>
                  {c.unread}
                </T>
              </Grad>
            ) : null}
          </Row>
        )}
      />
    </Screen>
  );
}
