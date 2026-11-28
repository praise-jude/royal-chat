import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { ArrowLeft, Check, CheckCheck, Phone, Send, Video } from "lucide-react-native";
import { Avatar, Grad, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { api, shortTime, type ChatMessage, type Conversation } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

function Bubble({ m }: { m: ChatMessage }) {
  const { colors } = useTheme();
  const align = { maxWidth: "78%" as const, alignSelf: m.mine ? ("flex-end" as const) : ("flex-start" as const) };
  const body = (
    <>
      <T style={m.mine ? { color: fixed.onAccent } : undefined}>{m.body}</T>
      <View style={{ flexDirection: "row", justifyContent: m.mine ? "flex-end" : "flex-start", alignItems: "center", gap: 4 }}>
        <T size={11} style={m.mine ? { color: fixed.onAccent, opacity: 0.8 } : { opacity: 0.6 }}>
          {shortTime(m.at)}
        </T>
        {m.mine && (m.read ? <CheckCheck size={14} color={fixed.onAccent} /> : <Check size={14} color={fixed.onAccent} />)}
      </View>
    </>
  );
  return m.mine ? (
    <Grad style={[align, { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: 6 }]}>{body}</Grad>
  ) : (
    <View style={[align, { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: colors.surfaceStrong }]}>
      {body}
    </View>
  );
}

export default function Conversation_() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [other, setOther] = useState<Conversation["other"] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const list = useRef<FlatList<ChatMessage>>(null);
  const lastId = useRef(0);

  // Who is this chat with?
  useEffect(() => {
    api<{ conversations: Conversation[] }>("/conversations", { token })
      .then((r) => setOther(r.conversations.find((c) => c.id === id)?.other ?? null))
      .catch(() => {});
  }, [id, token]);

  // Load, then poll for new messages every 2.5s while the screen is open.
  useEffect(() => {
    let stop = false;
    lastId.current = 0;
    const pull = async (reset: boolean) => {
      try {
        const r = await api<{ messages: ChatMessage[] }>(`/conversations/${id}/messages${reset ? "" : `?after=${lastId.current}`}`, { token });
        if (stop) return;
        if (reset) setMessages(r.messages);
        else if (r.messages.length) setMessages((m) => [...m, ...r.messages]);
        if (r.messages.length) lastId.current = r.messages[r.messages.length - 1].id;
      } catch (e) {
        if (!stop && (e as { status?: number }).status === 404) setError("This conversation doesn't exist.");
      }
    };
    pull(true);
    const t = setInterval(() => pull(false), 2500);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [id, token]);

  async function submit() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setError("");
    try {
      const { message } = await api<{ message: ChatMessage }>(`/conversations/${id}/messages`, { token, body: { body } });
      setMessages((m) => [...m, message]);
      lastId.current = message.id;
    } catch (e) {
      setDraft(body);
      setError((e as Error).message);
    }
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
            <Avatar initials={name.slice(0, 2).toUpperCase()} size={38} />
            <View>
              <T heavy>{name}</T>
              {other ? (
                <T muted size={12}>
                  @{other.username}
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
          renderItem={({ item }) => <Bubble m={item} />}
        />
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16 }}>
            {error}
          </T>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
          <TextInput
            accessibilityLabel="Message"
            value={draft}
            onChangeText={setDraft}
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
    </Screen>
  );
}
