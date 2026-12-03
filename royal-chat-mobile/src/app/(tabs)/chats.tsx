import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { Archive, BellOff, Pin, Search, Sparkles, SquarePen, Star } from "lucide-react-native";
import VerifiedBadge from "@/components/VerifiedBadge";
import { Avatar, Grad, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { api, avatarUrl, shortTime, type Conversation } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

export default function Chats() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread" | "people" | "groups">("all");

  // Refresh when the tab is focused, then every 4 seconds while it stays focused (no push yet).
  useFocusEffect(
    useCallback(() => {
      let stop = false;
      const load = async () => {
        try {
          const r = await api<{ conversations: Conversation[] }>("/conversations", { token });
          if (!stop) {
            setConvs(r.conversations);
            setError("");
            setLoaded(true);
          }
        } catch (e) {
          if (!stop) setError((e as Error).message);
        }
      };
      load();
      const t = setInterval(load, 4000);
      return () => {
        stop = true;
        clearInterval(t);
      };
    }, [token]),
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return convs.filter((c) => c.other.displayName.toLowerCase().includes(q) || c.other.username.includes(q));
    return convs.filter((c) => c.archived === showArchived).filter((c) => (filter === "unread" ? c.unread > 0 : filter === "people" ? c.kind === "direct" : filter === "groups" ? c.kind === "group" : true));
  }, [convs, query, showArchived, filter]);
  const archivedCount = convs.filter((c) => c.archived).length;

  return (
    <Screen>
      <Header
        title="Chats"
        right={
          <>
            <IconButton label="Starred messages" onPress={() => router.push("/starred")}>
              <Star size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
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
      {error ? (
        <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16, paddingBottom: 6 }}>
          {error}
        </T>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingBottom: 6 }}>
        {([
          ["all", "All"],
          ["unread", "Unread"],
          ["people", "People"],
          ["groups", "Groups"],
        ] as const).map(([k, label]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: filter === k }} onPress={() => setFilter(k)} style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: filter === k ? "#6f86ff" : colors.divider, backgroundColor: filter === k ? "rgba(111,134,255,0.3)" : undefined }}>
            <T size={13}>
              {label}
              {k === "unread" && convs.some((c) => c.unread > 0 && !c.archived) ? ` ${convs.filter((c) => c.unread > 0 && !c.archived).length}` : ""}
            </T>
          </Pressable>
        ))}
      </View>
      {!query.trim() && (archivedCount > 0 || showArchived) ? (
        <Row onPress={() => setShowArchived((v) => !v)}>
          <Archive size={22} color={colors.text} />
          <T semi style={{ flex: 1 }}>
            {showArchived ? "Back to chats" : "Archived"}
          </T>
          {!showArchived ? <T muted>{archivedCount}</T> : null}
        </Row>
      ) : null}
      <FlatList
        data={visible}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={
          loaded ? (
            <T muted style={{ padding: 16 }}>
              {convs.length === 0 ? "No chats yet. Tap the pencil to find someone by username." : `No chats match “${query}”.`}
            </T>
          ) : undefined
        }
        renderItem={({ item: c }) => (
          <Row onPress={() => router.push(`/chat/${c.id}`)}>
            <Avatar initials={c.other.displayName.slice(0, 2).toUpperCase()} size={48} online={c.online} photo={c.kind === "direct" && c.other.avatarV ? { uri: avatarUrl(c.other.id, c.other.avatarV), token } : null} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 }}>
                  <T semi numberOfLines={1} style={{ flexShrink: 1 }}>
                    {c.other.displayName}
                  </T>
                  {c.other.verified ? <VerifiedBadge /> : null}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {c.pinned ? <Pin size={11} color={colors.muted} /> : null}
                  {c.muted ? <BellOff size={11} color={colors.muted} /> : null}
                  <T muted size={11}>
                    {c.last ? shortTime(c.last.at) : ""}
                  </T>
                </View>
              </View>
              <T muted size={13} numberOfLines={1}>
                {c.last ? `${c.last.mine ? "You: " : c.last.sender ? `${c.last.sender}: ` : ""}${c.last.body}` : "Say hello"}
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
