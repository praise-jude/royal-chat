import { useToastState } from "@/lib/toast";
import { useCallback, useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { Button, T, inputStyle } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);

/** Chat lock: a PIN that hides locked chats until you enter it. Lock a chat from its menu. */
export default function ChatLock() {
  const { token } = useSession();
  const { colors } = useTheme();
  const [st, setSt] = useState<{ hasPin: boolean; unlocked: boolean } | null>(null);
  const [pin, setPin] = useState("");
  const [cur, setCur] = useState("");
  const [msg, setMsg] = useToastState();
  const load = useCallback(() => {
    api<{ hasPin: boolean; unlocked: boolean }>("/me/chat-lock", { token })
      .then(setSt)
      .catch(() => {});
  }, [token]);
  useEffect(load, [load]);
  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      setPin("");
      setCur("");
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const box = (label: string, v: string, set: (s: string) => void) => (
    <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.muted} selectionColor={fixed.accent} secureTextEntry keyboardType="number-pad" maxLength={8} value={v} onChangeText={(x) => set(digits(x))} style={inputStyle(colors)} />
  );
  return (
    <SettingScreen title="Chat lock">
      <T muted>Lock private chats behind a PIN. A locked chat shows “🔒 Locked chat” in your list and can’t be opened until you enter the PIN. Lock a chat from the ⋯ menu inside it.</T>
      {msg ? <T size={13}>{msg}</T> : null}
      {st ? (
        <>
          <T heavy>{st.hasPin ? "Change PIN" : "Set a chat PIN"}</T>
          {st.hasPin ? box("Current PIN", cur, setCur) : null}
          {box("New PIN (4 to 8 digits)", pin, setPin)}
          <Button label="Save PIN" disabled={pin.length < 4 || (st.hasPin && cur.length < 4)} onPress={() => run(() => api("/me/chat-lock", { token, method: "PUT", body: { pin, current: cur } }), "PIN saved.")} />
          {st.hasPin && st.unlocked ? <Button kind="secondary" label="Lock chats now" onPress={() => run(() => api("/me/chat-lock/lock", { token, body: {} }), "Locked chats are hidden again.")} /> : null}
          {st.hasPin ? (
            <Pressable accessibilityRole="button" disabled={cur.length < 4} onPress={() => run(() => api("/me/chat-lock", { token, method: "DELETE", body: { pin: cur } }), "PIN removed.")} style={{ padding: 10, opacity: cur.length < 4 ? 0.4 : 1 }}>
              <T size={13} style={{ color: "#ff6b7a" }}>
                Remove PIN (type the current PIN above first)
              </T>
            </Pressable>
          ) : null}
        </>
      ) : (
        <T muted>Loading…</T>
      )}
      <View />
    </SettingScreen>
  );
}
