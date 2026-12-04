import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { ArrowLeft, Send, Sparkles } from "lucide-react-native";
import { Avatar, Grad, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type Msg = { role: "user" | "assistant"; content: string; error?: boolean };
const IDEAS = ["Write a polite reply to a customer", "Translate “good morning” to Yoruba", "Explain how interest works, simply", "Help me write a post for my business"];

/** Royal AI: a real assistant. What you type here is sent to the AI service for an answer; your chats are never shared. */
export default function RoyalAi() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [thread, setThread] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Msg>>(null);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...thread.filter((m) => !m.error), { role: "user", content: q }];
    setThread(next);
    setDraft("");
    setBusy(true);
    try {
      const r = await api<{ reply: string }>("/ai/chat", { token, body: { messages: next.slice(-12).map((m) => ({ role: m.role, content: m.content })) } });
      setThread([...next, { role: "assistant", content: r.reply }]);
    } catch (e) {
      setThread([...next, { role: "assistant", content: (e as Error).message || "Couldn't reach Royal AI.", error: true }]);
    }
    setBusy(false);
  }

  return (
    <Screen edges={["top", "bottom"]}>
      <Header
        left={
          <>
            <IconButton label="Back" onPress={() => router.back()}>
              <ArrowLeft size={22} color={colors.text} />
            </IconButton>
            <Avatar size={38}>
              <Sparkles size={18} color="#fff" />
            </Avatar>
            <View>
              <T heavy>Royal AI</T>
              <T accent size={12}>
                Ask anything · your chats stay private
              </T>
            </View>
          </>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          data={thread}
          keyExtractor={(_, i) => String(i)}
          contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            <View style={{ gap: 10 }}>
              <T muted>Hi! I can write and rewrite messages, translate (including Yoruba, Hausa, Igbo and Pidgin), explain things and help with homework or your business.</T>
              <T muted size={12}>
                What you type here is sent to our AI service to get an answer. Your Royal Chat messages, contacts and files are never shared with it.
              </T>
              {IDEAS.map((i) => (
                <Pressable key={i} accessibilityRole="button" onPress={() => ask(i)} style={{ padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
                  <T size={14}>{i}</T>
                </Pressable>
              ))}
            </View>
          }
          ListFooterComponent={busy ? <T muted>Royal AI is thinking…</T> : undefined}
          renderItem={({ item: m }) =>
            m.role === "user" ? (
              <Grad style={{ maxWidth: "82%", alignSelf: "flex-end", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: 6 }}>
                <T style={{ color: fixed.onAccent }}>{m.content}</T>
              </Grad>
            ) : (
              <View style={{ maxWidth: "88%", alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: colors.surfaceStrong }}>
                <T style={m.error ? { color: "#ff9aa5" } : undefined}>{m.content}</T>
              </View>
            )
          }
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
          <TextInput
            accessibilityLabel="Ask Royal AI"
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => ask(draft)}
            placeholder="Ask Royal AI anything"
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            returnKeyType="send"
            maxLength={2000}
            style={[inputStyle(colors), { flex: 1, borderRadius: 22 }]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!draft.trim() || busy} onPress={() => ask(draft)} style={{ opacity: draft.trim() && !busy ? 1 : 0.45 }}>
            <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
              <Send size={20} color={fixed.onAccent} />
            </Grad>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
