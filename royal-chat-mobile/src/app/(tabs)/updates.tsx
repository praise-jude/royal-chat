import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { Image, Pressable, ScrollView, TextInput, View } from "react-native";
import { ImagePlus, Megaphone, Plus } from "lucide-react-native";
import StoryModal from "@/components/StoryModal";
import { Avatar, Button, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { API_URL, BG_COLORS, STATUS_BGS, ago, api, avatarUrl, shortTime, type Community, type StatusGroup } from "@/lib/api";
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
  const { token, me } = useSession();
  const [groups, setGroups] = useState<StatusGroup[]>([]);
  const [channels, setChannels] = useState<Community[]>([]);
  const [viewing, setViewing] = useState<StatusGroup | null>(null);
  const [composing, setComposing] = useState(false);
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState("");
  const [bg, setBg] = useState<string>("violet");
  const [photo, setPhoto] = useState<{ uri: string; type: string } | null>(null);
  const [busy, setBusy] = useState(false);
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

  function view(g: StatusGroup) {
    setViewing(g);
  }

  async function pickPhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setError("Allow photo access in Settings to add a picture.");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    const a = r.canceled ? null : r.assets[0];
    if (a) setPhoto({ uri: a.uri, type: a.mimeType === "image/png" || a.mimeType === "image/webp" ? a.mimeType : "image/jpeg" });
  }

  async function post() {
    setError("");
    setBusy(true);
    try {
      if (photo) {
        const blob = await (await fetch(photo.uri)).blob();
        const res = await fetch(`${API_URL}/api/updates/photo`, { method: "POST", headers: { "content-type": photo.type, "x-body": encodeURIComponent(draft.trim()), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: blob });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((d as { error?: string }).error ?? "Upload failed.");
        if ((d as { warning?: string }).warning) setNotice((d as { warning?: string }).warning!);
      } else {
        const r = await api<{ warning?: string }>("/updates", { token, body: { body: draft.trim(), bg } });
        if (r.warning) setNotice(r.warning);
      }
      setDraft("");
      setPhoto(null);
      setComposing(false);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);

  return (
    <Screen>
      <Header title="Updates" />
      <ScrollView keyboardShouldPersistTaps="handled">
        {composing ? (
          <View style={{ padding: 16, gap: 10 }}>
            <View style={{ borderRadius: 22, overflow: "hidden", minHeight: 190, justifyContent: "center", padding: 14 }}>
              <LinearGradient colors={BG_COLORS[photo ? "photo" : bg]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              {photo ? <Image source={{ uri: photo.uri }} resizeMode="cover" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
              <TextInput
                accessibilityLabel="New status"
                value={draft}
                onChangeText={setDraft}
                placeholder={photo ? "Add a caption…" : "What's on your mind? (lasts 24 hours)"}
                placeholderTextColor="rgba(255,255,255,0.7)"
                selectionColor="#fff"
                maxLength={280}
                multiline
                autoFocus
                style={{ color: "#fff", fontSize: photo ? 16 : 24, fontWeight: "800", textAlign: "center", textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 8 }}
              />
            </View>
            {!photo ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {STATUS_BGS.map((b) => (
                  <Pressable key={b} accessibilityRole="button" accessibilityLabel={`${b} background`} onPress={() => setBg(b)}>
                    <LinearGradient colors={BG_COLORS[b]} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: bg === b ? "#fff" : "transparent" }} />
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <Button label={busy ? "Posting…" : "Post status"} disabled={busy || (!draft.trim() && !photo)} onPress={post} style={{ flex: 1 }} />
              <Button label={photo ? "Remove photo" : "📷 Add photo"} kind="secondary" onPress={() => (photo ? setPhoto(null) : pickPhoto())} />
              <Button label="Cancel" kind="secondary" onPress={() => { setComposing(false); setPhoto(null); }} />
            </View>
          </View>
        ) : (
          <View style={{ margin: 16, marginBottom: 4, padding: 14, borderRadius: 18, backgroundColor: colors.surface, gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={mine ? "View my status" : "Add a status"} onPress={() => (mine ? view(mine) : setComposing(true))} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              {me ? <Avatar initials={me.displayName.slice(0, 2).toUpperCase()} size={52} ring={mine ? "seen" : undefined} photo={me.avatarV ? { uri: avatarUrl(me.id, me.avatarV), token } : null} /> : null}
              <View style={{ flex: 1 }}>
                <T heavy>My status</T>
                <T muted size={13} numberOfLines={2}>
                  {mine
                    ? `${mine.statuses.length} update${mine.statuses.length === 1 ? "" : "s"} · ${mine.statuses.reduce((n, x) => n + (x.views ?? 0), 0)} views · ${mine.statuses[mine.statuses.length - 1].body || "📷 Photo"}`
                    : "Share a photo or a thought. It lasts 24 hours."}
                </T>
              </View>
            </Pressable>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {mine ? <Button label="View mine" kind="secondary" onPress={() => view(mine)} style={{ flex: 1 }} /> : null}
              <Button label="+ Add status" onPress={() => setComposing(true)} style={{ flex: 1 }} />
            </View>
          </View>
        )}
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16, paddingTop: 8 }}>
            {error}
          </T>
        ) : null}
        {notice ? (
          <Pressable accessibilityRole="button" onPress={() => setNotice("")}>
            <T size={13} style={{ color: colors.accentText, paddingHorizontal: 16, paddingTop: 8 }}>
              {notice} (tap to dismiss)
            </T>
          </Pressable>
        ) : null}

        <SectionLabel>Status</SectionLabel>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingBottom: 16 }}
          style={{ borderBottomWidth: 1, borderBottomColor: colors.divider, flexGrow: 0 }}
        >
          <Pressable accessibilityRole="button" onPress={() => (mine ? view(mine) : setComposing(true))} style={{ alignItems: "center", gap: 6, paddingTop: 6 }}>
            {mine ? (
              <Avatar initials={mine.user.displayName.slice(0, 2).toUpperCase()} size={56} ring="seen" photo={mine.user.avatarV ? { uri: avatarUrl(mine.user.id, mine.user.avatarV), token } : null} />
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
                <Avatar initials={g.user.displayName.slice(0, 2).toUpperCase()} size={56} ring={fresh ? "new" : "seen"} photo={g.user.avatarV ? { uri: avatarUrl(g.user.id, g.user.avatarV), token } : null} />
                <T size={12}>{g.user.displayName.split(" ")[0]}</T>
                <T size={10} muted>
                  {ago(g.statuses[g.statuses.length - 1].at)}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
        {others.length === 0 ? (
          <T muted size={13} style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            Statuses from people you chat with appear here for 24 hours.
          </T>
        ) : null}

        <SectionLabel>Recent updates</SectionLabel>
        {others.map((g) => {
          const last = g.statuses[g.statuses.length - 1];
          const fresh = g.statuses.filter((s) => !s.viewed).length;
          return (
            <Pressable key={`row-${g.user.id}`} accessibilityRole="button" onPress={() => view(g)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
              <Avatar initials={g.user.displayName.slice(0, 2).toUpperCase()} size={44} ring={fresh ? "new" : "seen"} photo={g.user.avatarV ? { uri: avatarUrl(g.user.id, g.user.avatarV), token } : null} />
              <View style={{ flex: 1 }}>
                <T semi>
                  {g.user.displayName}
                  {fresh ? `  ·  ${fresh} new` : ""}
                </T>
                <T muted size={13} numberOfLines={2}>
                  {g.statuses.length} update{g.statuses.length === 1 ? "" : "s"} · {ago(last.at)} · {last.body || "📷 Photo"}
                </T>
              </View>
            </Pressable>
          );
        })}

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
      <StoryModal group={viewing} onClose={() => { setViewing(null); void load(); }} onChanged={load} />
    </Screen>
  );
}
