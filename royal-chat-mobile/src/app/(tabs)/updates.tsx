import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Megaphone, Plus, X } from "lucide-react-native";
import { Avatar, Button, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { api, initials, shortTime, type Community, type StatusGroup } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

function SectionLabel({ children }: { children: string }) {
  return (
    <T heavy size={13} style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>
      {children}
    </T>
  );
}

export default function Updates() {
  const { colors } = useTheme();
  const { token } = useSession();
  const [groups, setGroups] = useState<StatusGroup[]>([]);
  const [channels, setChannels] = useState<Community[]>([]);
  const [viewing, setViewing] = useState<StatusGroup | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [g, c] = await Promise.all([
        api<{ groups: StatusGroup[] }>("/updates", { token }),
        api<{ communities: Community[] }>("/communities", { token }),
      ]);
      setGroups(g.groups);
      setChannels(c.communities.filter((x) => x.joined && x.last));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 10000);
      return () => clearInterval(t);
    }, [load]),
  );

  async function view(g: StatusGroup) {
    setViewing(g);
    const unseen = g.statuses.filter((s) => !s.viewed);
    await Promise.all(unseen.map((s) => api(`/updates/${s.id}/view`, { token, body: {} }).catch(() => {})));
    if (unseen.length) load();
  }

  async function post() {
    setError("");
    try {
      await api("/updates", { token, body: { body: draft.trim() } });
      setDraft("");
      setComposing(false);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);

  return (
    <Screen>
      <Header title="Updates" />
      <ScrollView keyboardShouldPersistTaps="handled">
        <SectionLabel>Status</SectionLabel>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingBottom: 16 }}
          style={{ borderBottomWidth: 1, borderBottomColor: colors.divider, flexGrow: 0 }}
        >
          <Pressable accessibilityRole="button" onPress={() => (mine ? view(mine) : setComposing(true))} style={{ alignItems: "center", gap: 6, paddingTop: 6 }}>
            {mine ? (
              <Avatar initials={initials(mine.user.displayName)} size={56} ring="seen" />
            ) : (
              <View style={{ width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderStyle: "dashed", borderColor: "#6f86ff", alignItems: "center", justifyContent: "center" }}>
                <Plus size={24} color={colors.accentText} />
              </View>
            )}
            <T size={12}>My status</T>
          </Pressable>
          {others.map((g) => {
            const fresh = g.statuses.some((s) => !s.viewed);
            return (
              <Pressable
                key={g.user.id}
                accessibilityRole="button"
                accessibilityLabel={`${g.user.displayName}'s status, ${fresh ? "new" : "viewed"}`}
                onPress={() => view(g)}
                style={{ alignItems: "center", gap: 6 }}
              >
                <Avatar initials={initials(g.user.displayName)} size={56} ring={fresh ? "new" : "seen"} />
                <T size={12}>{g.user.displayName.split(" ")[0]}</T>
              </Pressable>
            );
          })}
        </ScrollView>
        {others.length === 0 ? (
          <T muted size={13} style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            Statuses from people you chat with appear here for 24 hours.
          </T>
        ) : null}

        {composing ? (
          <View style={{ padding: 16, gap: 10 }}>
            <TextInput
              accessibilityLabel="New status"
              value={draft}
              onChangeText={setDraft}
              placeholder="What's on your mind? (lasts 24 hours)"
              placeholderTextColor={colors.muted}
              selectionColor={fixed.accent}
              maxLength={280}
              autoFocus
              style={inputStyle(colors)}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="Post status" disabled={!draft.trim()} onPress={post} style={{ flex: 1 }} />
              <Button label="Cancel" kind="secondary" onPress={() => setComposing(false)} />
            </View>
          </View>
        ) : (
          <View style={{ padding: 16, paddingBottom: 0 }}>
            <Button label="Add a status" kind="secondary" onPress={() => setComposing(true)} />
          </View>
        )}
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16, paddingTop: 8 }}>
            {error}
          </T>
        ) : null}

        {viewing ? (
          <View style={{ margin: 16, padding: 16, gap: 8, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T semi accent size={12}>
                {viewing.mine ? "Your status" : viewing.user.displayName}
              </T>
              <IconButton label="Close" onPress={() => setViewing(null)}>
                <X size={18} color={colors.text} />
              </IconButton>
            </View>
            {viewing.statuses.map((s) => (
              <T key={s.id}>
                {s.body} <T muted size={12}>· {shortTime(s.at)}</T>
              </T>
            ))}
          </View>
        ) : null}

        <SectionLabel>Channels</SectionLabel>
        {channels.length === 0 ? (
          <T muted size={13} style={{ paddingHorizontal: 16 }}>
            Communities you join show their latest post here.
          </T>
        ) : null}
        {channels.map((c) => (
          <Row key={c.id}>
            <Avatar tone="alt" size={46}>
              <Megaphone size={20} color="#fff" />
            </Avatar>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <T semi numberOfLines={1} style={{ flexShrink: 1 }}>
                  {c.name}
                </T>
                <T muted size={11}>
                  {c.last ? shortTime(c.last.at) : ""}
                </T>
              </View>
              <T muted size={13} numberOfLines={1}>
                {c.last?.body}
              </T>
            </View>
          </Row>
        ))}
      </ScrollView>
    </Screen>
  );
}
