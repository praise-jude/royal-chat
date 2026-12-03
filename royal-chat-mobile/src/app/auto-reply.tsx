import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Button, T, inputStyle } from "@/components/ui";
import { SettingScreen, useFullMe, type FullMe } from "@/components/SettingScreen";
import { fixed, useTheme } from "@/lib/theme";

const MODES: [string, string, string][] = [
  ["off", "Off", "No automatic replies."],
  ["away", "Away message", "Sends your message once an hour to anyone who writes to you."],
  ["rules", "Smart rules 👑", "Replies depend on keywords in their message (Premium)."],
  ["ai", "AI reply 👑", "Claude writes a short polite reply (Premium). Without the AI service on the server, your away message is sent."],
];

/** Auto-reply (AI chat automation). */
export default function AutoReply() {
  const { colors } = useTheme();
  const { me, msg, save } = useFullMe();
  const [a, setA] = useState<FullMe["autoReply"]>({ mode: "off", text: "", rules: [] });
  useEffect(() => {
    if (me) setA(me.autoReply);
  }, [me]);
  if (!me) return <SettingScreen title="Auto-reply"><T muted>Loading…</T></SettingScreen>;
  return (
    <SettingScreen title="Auto-reply">
      <T muted size={13}>
        Royal Chat answers for you when you&apos;re busy. It replies once an hour per chat, only in one-to-one chats that are not end-to-end encrypted, and marks it “🤖 Auto-reply”.
      </T>
      {MODES.map(([v, l, sub]) => (
        <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: a.mode === v }} onPress={() => setA({ ...a, mode: v })} style={{ padding: 12, borderRadius: 16, borderWidth: 1, borderColor: a.mode === v ? "#6f86ff" : colors.divider, backgroundColor: a.mode === v ? "rgba(111,134,255,0.2)" : undefined }}>
          <T semi>{l}</T>
          <T muted size={12}>
            {sub}
          </T>
        </Pressable>
      ))}
      {a.mode !== "off" ? (
        <TextInput accessibilityLabel="Away message" value={a.text} onChangeText={(t) => setA({ ...a, text: t })} multiline maxLength={500} placeholder="Thanks for your message! I'm away right now and will reply as soon as I can." placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={[inputStyle(colors), { minHeight: 80 }]} />
      ) : null}
      {a.mode === "rules" ? (
        <View style={{ gap: 8 }}>
          <T heavy>If their message contains…</T>
          {a.rules.map((r, i) => (
            <View key={i} style={{ gap: 4 }}>
              <TextInput accessibilityLabel="Keyword" value={r.when} onChangeText={(t) => setA({ ...a, rules: a.rules.map((x, j) => (j === i ? { ...x, when: t } : x)) })} placeholder="price" maxLength={40} placeholderTextColor={colors.muted} style={inputStyle(colors)} />
              <TextInput accessibilityLabel="Reply" value={r.reply} onChangeText={(t) => setA({ ...a, rules: a.rules.map((x, j) => (j === i ? { ...x, reply: t } : x)) })} placeholder="Reply with…" maxLength={500} placeholderTextColor={colors.muted} style={inputStyle(colors)} />
              <Pressable accessibilityRole="button" onPress={() => setA({ ...a, rules: a.rules.filter((_, j) => j !== i) })}>
                <T muted size={12}>
                  Remove rule
                </T>
              </Pressable>
            </View>
          ))}
          {a.rules.length < 20 ? <Button kind="secondary" label="+ Add a rule" onPress={() => setA({ ...a, rules: [...a.rules, { when: "", reply: "" }] })} /> : null}
        </View>
      ) : null}
      <Button label="Save auto-reply" onPress={() => void save({ autoReply: a }, "Auto-reply saved.")} />
      {msg ? <T>{msg}</T> : null}
      {!me.premium && (a.mode === "rules" || a.mode === "ai") ? <T muted size={13}>Smart rules and AI replies need Royal Premium.</T> : null}
    </SettingScreen>
  );
}
