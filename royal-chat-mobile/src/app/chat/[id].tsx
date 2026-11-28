import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from "react-native";
import { ArrowLeft, Check, CheckCheck, CornerUpLeft, Phone, Send, Trash2, Video, X } from "lucide-react-native";
import { Avatar, Grad, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { REACTIONS, api, presenceText, shortTime, type ChatMessage, type Conversation, type Peer } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

function Bubble({ m, other, onLongPress }: { m: ChatMessage; other: string; onLongPress: () => void }) {
  const { colors } = useTheme();
  const align = { maxWidth: "80%" as const, alignSelf: m.mine ? ("flex-end" as const) : ("flex-start" as const) };
  const body = (
    <>
      {m.replyTo && !m.deleted ? (
        <View style={{ marginBottom: 6, paddingVertical: 4, paddingHorizontal: 8, borderLeftWidth: 3, borderLeftColor: "#9fb1ff", borderRadius: 6, backgroundColor: "rgba(255,255,255,0.12)" }}>
          <T semi size={12} style={m.mine ? { color: fixed.onAccent } : undefined}>
            {m.replyTo.mine ? "You" : other}
          </T>
          <T size={13} numberOfLines={2} style={m.mine ? { color: fixed.onAccent } : { opacity: 0.8 }}>
            {m.replyTo.deleted ? "Message deleted" : m.replyTo.body}
          </T>
        </View>
      ) : null}
      <T style={[m.mine ? { color: fixed.onAccent } : undefined, m.deleted ? { fontStyle: "italic", opacity: 0.7 } : undefined]}>
        {m.deleted ? "This message was deleted" : m.body}
      </T>
      <View style={{ flexDirection: "row", justifyContent: m.mine ? "flex-end" : "flex-start", alignItems: "center", gap: 4 }}>
        <T size={11} style={m.mine ? { color: fixed.onAccent, opacity: 0.8 } : { opacity: 0.6 }}>
          {shortTime(m.at)}
        </T>
        {m.mine && !m.deleted ? (m.read ? <CheckCheck size={14} color={fixed.onAccent} /> : <Check size={14} color={fixed.onAccent} />) : null}
      </View>
    </>
  );
  return (
    <Pressable onLongPress={m.deleted ? undefined : onLongPress} style={[align, { gap: 2 }]}>
      {m.mine ? (
        <Grad style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: 6, opacity: m.deleted ? 0.6 : 1 }}>{body}</Grad>
      ) : (
        <View style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: colors.surfaceStrong }}>{body}</View>
      )}
      {m.reactions.length > 0 ? (
        <View style={{ flexDirection: "row", gap: 4, alignSelf: m.mine ? "flex-end" : "flex-start", marginTop: -4, paddingHorizontal: 6 }}>
          {m.reactions.map((r) => (
            <View
              key={r.emoji}
              style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: colors.bg, borderWidth: 1, borderColor: r.mine ? "#6f86ff" : colors.divider }}
            >
              <T size={13}>
                {r.emoji} {r.count > 1 ? r.count : ""}
              </T>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

export default function Conversation_() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [other, setOther] = useState<Conversation["other"] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [peer, setPeer] = useState<Peer | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sheet, setSheet] = useState<ChatMessage | null>(null);
  const [error, setError] = useState("");
  const list = useRef<FlatList<ChatMessage>>(null);
  const lastTyping = useRef(0);

  useEffect(() => {
    api<{ conversations: Conversation[] }>("/conversations", { token })
      .then((r) => setOther(r.conversations.find((c) => c.id === id)?.other ?? null))
      .catch(() => {});
  }, [id, token]);

  const pull = useCallback(async () => {
    try {
      const r = await api<{ messages: ChatMessage[]; peer: Peer }>(`/conversations/${id}/messages`, { token });
      setMessages(r.messages);
      setPeer(r.peer);
    } catch (e) {
      if ((e as { status?: number }).status === 404) setError("This conversation doesn't exist.");
    }
  }, [id, token]);

  // Refresh every 1.5s while the screen is open (messages, ticks, reactions, typing, presence).
  useEffect(() => {
    const first = setTimeout(pull, 0);
    const t = setInterval(pull, 1500);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [pull]);

  function onType(v: string) {
    setDraft(v);
    if (v && Date.now() - lastTyping.current > 2000) {
      lastTyping.current = Date.now();
      api(`/conversations/${id}/typing`, { token, method: "POST", body: {} }).catch(() => {});
    }
  }

  async function submit() {
    const body = draft.trim();
    if (!body) return;
    const reply = replyTo;
    setDraft("");
    setReplyTo(null);
    setError("");
    try {
      await api(`/conversations/${id}/messages`, { token, body: { body, replyTo: reply?.id } });
      await pull();
    } catch (e) {
      setDraft(body);
      setReplyTo(reply);
      setError((e as Error).message);
    }
  }

  async function react(m: ChatMessage, emoji: string) {
    setSheet(null);
    const mineNow = m.reactions.find((r) => r.mine)?.emoji;
    await api(`/conversations/${id}/messages/${m.id}/reaction`, {
      token,
      method: "PUT",
      body: { emoji: mineNow === emoji ? null : emoji },
    }).catch((e) => setError((e as Error).message));
    pull();
  }

  function remove(m: ChatMessage) {
    setSheet(null);
    Alert.alert("Delete for everyone?", "The message is removed for both of you.", [
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await api(`/conversations/${id}/messages/${m.id}`, { token, method: "DELETE" }).catch((e) => setError((e as Error).message));
          pull();
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  const name = other?.displayName ?? "Chat";
  return (
    <Screen edges={["top", "bottom"]}>
      <Header
        left={
          <>
            <IconButton label="Back" onPress={() => router.back()}>
              <ArrowLeft size={22} color={colors.text} />
            </IconButton>
            <Avatar initials={name.slice(0, 2).toUpperCase()} size={38} online={peer?.online} />
            <View>
              <T heavy>{name}</T>
              {peer ? (
                <T size={12} style={peer.online || peer.typing ? { color: fixed.online } : { opacity: 0.6 }}>
                  {presenceText(peer)}
                </T>
              ) : null}
            </View>
          </>
        }
        right={
          <>
            <IconButton label="Voice call (coming soon)" disabled>
              <Phone size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
            <IconButton label="Video call (coming soon)" disabled>
              <Video size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
          </>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={<T muted>No messages yet. Say hello.</T>}
          ListFooterComponent={
            peer?.typing ? (
              <View style={{ alignSelf: "flex-start", flexDirection: "row", gap: 4, padding: 13, borderRadius: 18, backgroundColor: colors.surfaceStrong }}>
                {[0, 1, 2].map((i) => (
                  <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.text, opacity: 0.45 }} />
                ))}
              </View>
            ) : undefined
          }
          renderItem={({ item }) => <Bubble m={item} other={name} onLongPress={() => setSheet(item)} />}
        />
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16 }}>
            {error}
          </T>
        ) : null}
        {replyTo ? (
          <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 12, padding: 8, gap: 8, borderLeftWidth: 3, borderLeftColor: "#6f86ff", borderRadius: 10, backgroundColor: colors.surface }}>
            <View style={{ flex: 1 }}>
              <T semi size={12}>
                Replying to {replyTo.mine ? "yourself" : name}
              </T>
              <T muted size={13} numberOfLines={1}>
                {replyTo.body}
              </T>
            </View>
            <IconButton label="Cancel reply" onPress={() => setReplyTo(null)}>
              <X size={18} color={colors.text} />
            </IconButton>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
          <TextInput
            accessibilityLabel="Message"
            value={draft}
            onChangeText={onType}
            onSubmitEditing={submit}
            placeholder={`Message ${name.split(" ")[0]}`}
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            returnKeyType="send"
            maxLength={4000}
            style={[inputStyle(colors), { flex: 1, borderRadius: 22 }]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!draft.trim()} onPress={submit} style={{ opacity: draft.trim() ? 1 : 0.45 }}>
            <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
              <Send size={20} color={fixed.onAccent} />
            </Grad>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setSheet(null)}>
          <Pressable style={{ padding: 16, gap: 6, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            <View style={{ flexDirection: "row", justifyContent: "space-around", paddingVertical: 8 }}>
              {REACTIONS.map((emoji) => (
                <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`React ${emoji}`} onPress={() => sheet && react(sheet, emoji)} style={{ padding: 8 }}>
                  <T size={28}>{emoji}</T>
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setReplyTo(sheet);
                setSheet(null);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}
            >
              <CornerUpLeft size={20} color={colors.text} />
              <T semi>Reply</T>
            </Pressable>
            {sheet?.mine ? (
              <Pressable accessibilityRole="button" onPress={() => sheet && remove(sheet)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
                <Trash2 size={20} color="#ff6b7a" />
                <T semi style={{ color: "#ff6b7a" }}>
                  Delete for everyone
                </T>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
