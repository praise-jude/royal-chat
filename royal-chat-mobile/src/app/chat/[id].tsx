import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { ArrowLeft, CheckCheck, FileText, Phone, Send, Video } from "lucide-react-native";
import { Avatar, Grad, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { useChats } from "@/lib/chats";
import type { Message } from "@/lib/data";
import { fixed, useTheme } from "@/lib/theme";

function Bubble({ m, onDelete }: { m: Message; onDelete: () => void }) {
  const { colors } = useTheme();
  const mine = m.from === "me";
  const align = { maxWidth: "78%" as const, alignSelf: mine ? ("flex-end" as const) : ("flex-start" as const) };
  const askDelete = () => {
    if (!mine) return;
    Alert.alert("Delete message?", "This removes it from this device.", [
      { text: "Delete", style: "destructive", onPress: onDelete },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  if (m.kind === "file") {
    return (
      <Pressable
        onLongPress={askDelete}
        style={[
          align,
          {
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            padding: 12,
            borderRadius: 18,
            backgroundColor: colors.surfaceStrong,
            borderWidth: 1,
            borderColor: colors.divider,
          },
        ]}
      >
        <FileText size={28} color={colors.text} strokeWidth={1.8} />
        <View>
          <T semi>{m.name}</T>
          <T muted size={12}>
            {m.size}
          </T>
        </View>
      </Pressable>
    );
  }

  const body = (
    <>
      <T style={mine ? { color: fixed.onAccent } : undefined}>{m.text}</T>
      {mine && (
        <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 4 }}>
          <T size={11} style={{ color: fixed.onAccent, opacity: 0.8 }}>
            {m.time}
          </T>
          {m.read && <CheckCheck size={14} color={fixed.onAccent} />}
        </View>
      )}
    </>
  );
  return (
    <Pressable onLongPress={askDelete} style={align}>
      {mine ? (
        <Grad style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: 6 }}>{body}</Grad>
      ) : (
        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 9,
            borderRadius: 20,
            borderBottomLeftRadius: 6,
            backgroundColor: colors.surfaceStrong,
          }}
        >
          {body}
        </View>
      )}
    </Pressable>
  );
}

export default function Conversation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { chats, markRead, send, deleteMessage } = useChats();
  const [draft, setDraft] = useState("");
  const list = useRef<FlatList<Message>>(null);
  const chat = chats.find((c) => c.contact.id === id);

  useEffect(() => {
    if (id) markRead(id);
  }, [id, markRead]);

  const back = (
    <IconButton label="Back" onPress={() => router.back()}>
      <ArrowLeft size={22} color={colors.text} />
    </IconButton>
  );

  if (!chat) {
    return (
      <Screen>
        <Header left={back} />
        <T muted style={{ padding: 16 }}>
          This conversation doesn&apos;t exist.
        </T>
      </Screen>
    );
  }

  function submit() {
    const text = draft.trim();
    if (!text) return;
    send(chat!.contact.id, text);
    setDraft("");
  }

  return (
    <Screen edges={["top", "bottom"]}>
      <Header
        left={
          <>
            {back}
            <Avatar initials={chat.contact.initials} tone={chat.contact.tone} size={38} online={chat.online} />
            <View>
              <T heavy>{chat.contact.name}</T>
              {chat.typing ? (
                <T size={12} style={{ color: fixed.online }}>
                  typing…
                </T>
              ) : chat.online ? (
                <T size={12} style={{ color: fixed.online }}>
                  online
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
          data={chat.messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => <Bubble m={item} onDelete={() => deleteMessage(chat.contact.id, item.id)} />}
          ListFooterComponent={
            chat.typing ? (
              <View
                accessibilityLabel={`${chat.contact.name} is typing`}
                style={{
                  alignSelf: "flex-start",
                  flexDirection: "row",
                  gap: 4,
                  padding: 13,
                  borderRadius: 18,
                  backgroundColor: colors.surfaceStrong,
                }}
              >
                {[0, 1, 2].map((i) => (
                  <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.text, opacity: 0.45 }} />
                ))}
              </View>
            ) : undefined
          }
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
          <TextInput
            accessibilityLabel="Message"
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={submit}
            placeholder={`Message ${chat.contact.name.split(" ")[0]}`}
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            returnKeyType="send"
            style={[inputStyle(colors), { flex: 1, borderRadius: 22 }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            disabled={!draft.trim()}
            onPress={submit}
            style={{ opacity: draft.trim() ? 1 : 0.45 }}
          >
            <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
              <Send size={20} color={fixed.onAccent} />
            </Grad>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
