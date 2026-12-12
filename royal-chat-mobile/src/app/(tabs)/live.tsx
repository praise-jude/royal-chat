import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { Radio } from "lucide-react-native";
import VerifiedBadge from "@/components/VerifiedBadge";
import { Avatar, Button, Header, Screen, T, inputStyle } from "@/components/ui";
import { api, avatarUrl } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type LiveItem = { id: string; title: string; description?: string; visibility?: "public" | "followers" | "private"; following?: boolean; friend?: boolean; host: { id: string; name: string; avatarV: number; verified: boolean }; viewers: number; mine: boolean };

/** Live: see who is live right now, watch, or go live yourself. */
export default function LiveTab() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [lives, setLives] = useState<LiveItem[]>([]);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [vis, setVis] = useState<"public" | "followers" | "private">("public");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"" | "friends" | "following" | "popular">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    api<{ lives: LiveItem[] }>(`/lives?q=${encodeURIComponent(q.trim())}&filter=${filter}`, { token })
      .then((r) => setLives(r.lives))
      .catch(() => {});
  }, [token, q, filter]);
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 4000);
      return () => clearInterval(t);
    }, [load]),
  );

  async function goLive() {
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ id: string }>("/lives", { token, body: { title, description: desc, visibility: vis } });
      router.push({ pathname: "/live/[id]", params: { id: r.id, host: "1" } });
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <Screen>
      <Header title="Live" />
      <View style={{ padding: 16, gap: 10 }}>
        <T muted size={13}>
          Go live from your camera. Friends can watch, chat and send you gifts.
        </T>
        <TextInput accessibilityLabel="Live title" value={title} onChangeText={setTitle} maxLength={80} placeholder="What's your live about? (optional)" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
        <TextInput accessibilityLabel="Live description" value={desc} onChangeText={setDesc} maxLength={300} placeholder="Description (optional)" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {([["public", "🌍 Public"], ["followers", "👥 Followers only"], ["private", "🔒 Private"]] as const).map(([v, label]) => (
            <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: vis === v }} onPress={() => setVis(v)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: vis === v ? "#6f6cff" : colors.surface, borderWidth: 1, borderColor: colors.divider }}>
              <T size={13} semi style={{ color: vis === v ? "#fff" : colors.text }}>{label}</T>
            </Pressable>
          ))}
        </View>
        <Button label={busy ? "Starting…" : "🟢 Go live"} disabled={busy} onPress={goLive} />
        {err ? <T style={{ color: "#ff9aa5" }}>{err}</T> : null}
        <T heavy size={16} style={{ marginTop: 6 }}>
          Live now
        </T>
        <TextInput accessibilityLabel="Search live broadcasts" value={q} onChangeText={setQ} placeholder="Search by name or title" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {([["", "All"], ["following", "Following"], ["friends", "Friends"], ["popular", "Popular"]] as const).map(([v, label]) => (
            <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: filter === v }} onPress={() => setFilter(v)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: filter === v ? "#6f6cff" : colors.surface, borderWidth: 1, borderColor: colors.divider }}>
              <T size={13} semi style={{ color: filter === v ? "#fff" : colors.text }}>{label}</T>
            </Pressable>
          ))}
        </View>
      </View>
      <FlatList
        data={lives}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 24 }}
        ListEmptyComponent={<T muted>No one is live right now. Be the first!</T>}
        renderItem={({ item: l }) => (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/live/[id]", params: { id: l.id, host: l.mine ? "1" : "0" } })} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider }}>
            <Avatar initials={l.host.name.slice(0, 2).toUpperCase()} size={52} ring="new" photo={l.host.avatarV ? { uri: avatarUrl(l.host.id, l.host.avatarV), token } : null} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <T semi numberOfLines={1} style={{ flexShrink: 1 }}>
                  {l.host.name}
                </T>
                {l.host.verified ? <VerifiedBadge size={14} /> : null}
              </View>
              <T muted size={13} numberOfLines={1}>
                {l.title}
                {l.visibility === "private" ? " 🔒" : l.visibility === "followers" ? " 👥" : ""}
              </T>
              {l.description ? (
                <T muted size={12} numberOfLines={1}>
                  {l.description}
                </T>
              ) : null}
            </View>
            <View style={{ alignItems: "flex-end", gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: "#16a34a" }}>
                <Radio size={11} color="#fff" />
                <T heavy size={11} style={{ color: "#fff" }}>
                  LIVE
                </T>
              </View>
              <T muted size={12}>
                👁 {l.viewers}
              </T>
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}
