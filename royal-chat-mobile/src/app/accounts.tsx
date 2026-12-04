import { useToastState } from "@/lib/toast";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Avatar, Button, T, inputStyle } from "@/components/ui";
import { SettingScreen } from "@/components/SettingScreen";
import { api, avatarUrl, type Me, type Person } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

/** Accounts: link more accounts and switch between them. */
export default function Accounts() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token, adopt } = useSession();
  const [list, setList] = useState<Person[]>([]);
  const [u, setU] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useToastState();
  const load = useCallback(() => {
    api<{ accounts: Person[] }>("/accounts", { token })
      .then((r) => setList(r.accounts))
      .catch(() => {});
  }, [token]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  async function switchTo(id: string) {
    try {
      const r = await api<{ token: string; user: Me }>("/accounts/switch", { token, body: { id } });
      await adopt(r.token, r.user);
      router.replace("/(tabs)/home");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  return (
    <SettingScreen title="Accounts">
      <T muted size={13}>
        Add another account and switch between them without logging in again.
      </T>
      {list.map((a) => (
        <View key={a.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)" }}>
          <Avatar initials={a.displayName.slice(0, 2).toUpperCase()} size={44} photo={a.avatarV ? { uri: avatarUrl(a.id, a.avatarV), token } : null} />
          <View style={{ flex: 1 }}>
            <T semi>{a.displayName}</T>
            <T muted size={13}>
              @{a.username}
            </T>
          </View>
          <Button label="Switch" onPress={() => switchTo(a.id)} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${a.displayName}`} onPress={() => api(`/accounts/${a.id}`, { token, method: "DELETE" }).then(load)}>
            <T muted>✕</T>
          </Pressable>
        </View>
      ))}
      <T heavy size={17} style={{ marginTop: 10 }}>
        Add account
      </T>
      <TextInput accessibilityLabel="Username or email" value={u} onChangeText={setU} autoCapitalize="none" autoCorrect={false} placeholder="Username or email of the other account" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
      <TextInput accessibilityLabel="Password" value={pw} onChangeText={setPw} secureTextEntry placeholder="Its password" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
      <Button
        label="Add account"
        disabled={!u.trim() || !pw}
        onPress={() =>
          api("/accounts", { token, body: { username: u.trim().toLowerCase(), password: pw } })
            .then(() => {
              setU("");
              setPw("");
              setMsg("Account added. You can switch to it now.");
              load();
            })
            .catch((e) => setMsg((e as Error).message))
        }
      />
      {msg ? <T>{msg}</T> : null}
    </SettingScreen>
  );
}
