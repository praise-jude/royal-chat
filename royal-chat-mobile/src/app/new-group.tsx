import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { ArrowLeft, Check } from "lucide-react-native";
import { Avatar, Button, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { api, type Me } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

export default function NewGroup() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Me[]>([]);
  const [picked, setPicked] = useState<Me[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ users: Me[] }>(`/users?q=${encodeURIComponent(query.trim())}`, { token })
        .then((r) => setFound(r.users))
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, token]);

  const has = (u: Me) => picked.some((p) => p.id === u.id);
  const toggle = (u: Me) => setPicked((p) => (has(u) ? p.filter((x) => x.id !== u.id) : [...p, u]));

  async function create() {
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>("/conversations/group", { token, body: { name: name.trim(), usernames: picked.map((u) => u.username) } });
      router.replace(`/chat/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const list = query.trim().length < 2 ? picked : found;
  return (
    <Screen>
      <Header
        title="New group"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ padding: 12, gap: 10 }}>
          <TextInput accessibilityLabel="Group name" value={name} onChangeText={setName} placeholder="Group name" placeholderTextColor={colors.muted} selectionColor={fixed.accent} maxLength={80} style={inputStyle(colors)} />
          <TextInput
            accessibilityLabel="Add people"
            value={query}
            onChangeText={setQuery}
            placeholder="Add people by username or name"
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            autoCapitalize="none"
            style={inputStyle(colors)}
          />
        </View>
        <T heavy size={13} muted style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
          {query.trim().length < 2 ? `ADDED (${picked.length})` : "RESULTS"}
        </T>
        {list.length === 0 ? (
          <T muted style={{ padding: 16 }}>
            {query.trim().length < 2 ? "Search to add people." : "No one found."}
          </T>
        ) : (
          list.map((u) => (
            <Row key={u.id} onPress={() => toggle(u)}>
              <Avatar initials={u.displayName.slice(0, 2).toUpperCase()} size={44} />
              <View style={{ flex: 1 }}>
                <T semi>{u.displayName}</T>
                <T muted size={13}>
                  @{u.username}
                </T>
              </View>
              {has(u) ? <Check size={20} color={colors.accentText} /> : null}
            </Row>
          ))
        )}
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", padding: 16 }}>
            {error}
          </T>
        ) : null}
        <View style={{ padding: 16 }}>
          <Button label={busy ? "Creating…" : `Create group (${picked.length})`} disabled={busy || !name.trim() || picked.length === 0} onPress={create} />
        </View>
      </ScrollView>
    </Screen>
  );
}
