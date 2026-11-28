import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { ArrowLeft, Send, Sparkles } from "lucide-react-native";
import { Avatar, Grad, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { aiFallback, aiThread, type AiMessage } from "@/lib/data";
import { fixed, useTheme } from "@/lib/theme";

export default function RoyalAi() {
  const router = useRouter();
  const { colors } = useTheme();
  const [thread, setThread] = useState<AiMessage[]>(aiThread);
  const [draft, setDraft] = useState("");
  const list = useRef<FlatList<AiMessage>>(null);

  function ask() {
    const text = draft.trim();
    if (!text) return;
    const n = thread.length;
    setThread([...thread, { id: `u${n}`, from: "user", text }, { id: `a${n}`, from: "ai", text: aiFallback }]);
    setDraft("");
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
                Private to you
              </T>
            </View>
          </>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          data={thread}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          renderItem={({ item: m }) => {
            const mine = m.from === "user";
            const body = (
              <>
                <T style={mine ? { color: fixed.onAccent } : undefined}>{m.text}</T>
                {m.bullets?.map((b) => (
                  <T key={b} size={14}>
                    · {b}
                  </T>
                ))}
                {m.caption ? (
                  <T muted size={11} style={{ marginTop: 4 }}>
                    {m.caption}
                  </T>
                ) : null}
              </>
            );
            return mine ? (
              <Grad
                style={{ maxWidth: "82%", alignSelf: "flex-end", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: 6 }}
              >
                {body}
              </Grad>
            ) : (
              <View
                style={{
                  maxWidth: "82%",
                  alignSelf: "flex-start",
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 20,
                  borderBottomLeftRadius: 6,
                  backgroundColor: colors.surfaceStrong,
                }}
              >
                {body}
              </View>
            );
          }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
          <TextInput
            accessibilityLabel="Ask Royal AI"
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={ask}
            placeholder="Ask Royal AI anything"
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            returnKeyType="send"
            style={[inputStyle(colors), { flex: 1, borderRadius: 22 }]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!draft.trim()} onPress={ask} style={{ opacity: draft.trim() ? 1 : 0.45 }}>
            <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
              <Send size={20} color={fixed.onAccent} />
            </Grad>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
