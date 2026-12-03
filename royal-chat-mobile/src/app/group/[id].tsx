import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, TextInput, View } from "react-native";
import { ArrowLeft, LogOut, ShieldCheck, ShieldOff, UserMinus, UserPlus } from "lucide-react-native";
import { Avatar, Button, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { api, type Me, type Member } from "@/lib/api";
import { rotateKey, shareCurrentKey } from "@/lib/e2e";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type Info = { title: string; myRole: "admin" | "member"; encrypted?: boolean; members: Member[] };

export default function GroupInfo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [info, setInfo] = useState<Info | null>(null);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Me[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<Info>(`/conversations/${id}/members`, { token });
      setInfo(r);
      setName(r.title);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id, token]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ users: Me[] }>(`/users?q=${encodeURIComponent(query.trim())}`, { token })
        .then((r) => setFound(r.users))
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, token]);

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setError("");
    try {
      await fn();
      after ? after() : await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const admin = info?.myRole === "admin";
  const inGroup = new Set(info?.members.map((m) => m.username));
  const meMember = info?.members.find((m) => m.me);
  return (
    <Screen>
      <Header
        title="Group info"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled">
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", padding: 16 }}>
            {error}
          </T>
        ) : null}
        {info ? (
          <>
            {admin ? (
              <View style={{ padding: 12, flexDirection: "row", gap: 8 }}>
                <TextInput accessibilityLabel="Group name" value={name} onChangeText={setName} maxLength={80} placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={[inputStyle(colors), { flex: 1 }]} />
                <Button label="Save" disabled={!name.trim() || name.trim() === info.title} onPress={() => run(() => api(`/conversations/${id}`, { token, method: "PATCH", body: { name: name.trim() } }))} />
              </View>
            ) : (
              <T heavy size={20} style={{ padding: 16 }}>
                {info.title}
              </T>
            )}
            <T heavy size={13} muted style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
              {info.members.length} MEMBERS
            </T>
            {info.members.map((m) => (
              <Row key={m.id}>
                <Avatar initials={m.displayName.slice(0, 2).toUpperCase()} size={42} online={m.online} />
                <View style={{ flex: 1 }}>
                  <T semi>
                    {m.me ? "You" : m.displayName}
                    {m.role === "admin" ? "  · Admin" : ""}
                  </T>
                  <T muted size={13}>
                    @{m.username}
                  </T>
                </View>
                {admin && !m.me ? (
                  <>
                    <IconButton label={m.role === "admin" ? "Remove admin" : "Make admin"} onPress={() => run(() => api(`/conversations/${id}/members/${m.id}`, { token, method: "PUT", body: { role: m.role === "admin" ? "member" : "admin" } }))}>
                      {m.role === "admin" ? <ShieldOff size={20} color={colors.text} /> : <ShieldCheck size={20} color={colors.accentText} />}
                    </IconButton>
                    <IconButton
                      label="Remove from group"
                      onPress={() =>
                        Alert.alert(`Remove ${m.displayName}?`, undefined, [
                          { text: "Remove", style: "destructive", onPress: () => run(async () => { await api(`/conversations/${id}/members/${m.id}`, { token, method: "DELETE" }); if (info?.encrypted) await rotateKey(id); }) },
                          { text: "Cancel", style: "cancel" },
                        ])
                      }
                    >
                      <UserMinus size={20} color="#ff6b7a" />
                    </IconButton>
                  </>
                ) : null}
              </Row>
            ))}
            {admin ? (
              <View style={{ padding: 12 }}>
                <TextInput accessibilityLabel="Add people" value={query} onChangeText={setQuery} placeholder="Add people by username" placeholderTextColor={colors.muted} selectionColor={fixed.accent} autoCapitalize="none" style={inputStyle(colors)} />
                {query.trim().length >= 2
                  ? found
                      .filter((u) => !inGroup.has(u.username))
                      .map((u) => (
                        <Row
                          key={u.id}
                          onPress={() =>
                            run(async () => { await api(`/conversations/${id}/members`, { token, body: { username: u.username } }); if (info?.encrypted) await shareCurrentKey(id); }, () => {
                              setQuery("");
                              setFound([]);
                              void load();
                            })
                          }
                        >
                          <UserPlus size={20} color={colors.accentText} />
                          <View>
                            <T semi>{u.displayName}</T>
                            <T muted size={13}>
                              @{u.username}
                            </T>
                          </View>
                        </Row>
                      ))
                  : null}
              </View>
            ) : null}
            <Row
              onPress={() =>
                meMember &&
                Alert.alert("Leave this group?", undefined, [
                  { text: "Leave", style: "destructive", onPress: () => run(() => api(`/conversations/${id}/members/${meMember.id}`, { token, method: "DELETE" }), () => router.replace("/(tabs)/chats")) },
                  { text: "Cancel", style: "cancel" },
                ])
              }
            >
              <LogOut size={22} color="#ff6b7a" />
              <T semi style={{ color: "#ff6b7a" }}>
                Leave group
              </T>
            </Row>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
