import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { ArrowLeft, Send } from "lucide-react-native";
import { Button, Grad, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { api, shortTime, type Community, type Post } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

export default function CommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [community, setCommunity] = useState<Community | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const loadCommunity = useCallback(async () => {
    const r = await api<{ communities: Community[] }>("/communities", { token });
    setCommunity(r.communities.find((c) => c.id === id) ?? null);
  }, [id, token]);

  const loadPosts = useCallback(async () => {
    try {
      setPosts((await api<{ posts: Post[] }>(`/communities/${id}/posts`, { token })).posts);
      setError("");
    } catch (e) {
      if ((e as { status?: number }).status !== 403) setError((e as Error).message);
    }
  }, [id, token]);

  useEffect(() => {
    loadCommunity().catch((e) => setError((e as Error).message));
  }, [loadCommunity]);

  // Refresh posts every 5s once joined.
  useEffect(() => {
    if (!community?.joined) return;
    const first = setTimeout(loadPosts, 0);
    const t = setInterval(loadPosts, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [community?.joined, loadPosts]);

  async function toggle() {
    if (!community) return;
    try {
      await api(`/communities/${id}/members`, { token, method: community.joined ? "DELETE" : "POST" });
      await loadCommunity();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function post() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    try {
      await api(`/communities/${id}/posts`, { token, body: { body } });
      await loadPosts();
    } catch (e) {
      setDraft(body);
      setError((e as Error).message);
    }
  }

  return (
    <Screen edges={["top", "bottom"]}>
      <Header
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
        title={community?.name ?? "Community"}
        right={community ? <Button label={community.joined ? "Leave" : "Join"} kind="secondary" onPress={toggle} style={{ borderRadius: 14 }} /> : undefined}
      />
      {community ? (
        <T muted style={{ paddingHorizontal: 16, paddingTop: 10 }}>
          {community.members} {community.members === 1 ? "member" : "members"}
          {community.description ? ` · ${community.description}` : ""}
        </T>
      ) : null}
      {error ? (
        <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16, paddingTop: 6 }}>
          {error}
        </T>
      ) : null}
      {community?.joined ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <FlatList
            data={posts}
            keyExtractor={(p) => String(p.id)}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            ListEmptyComponent={<T muted>No posts yet. Start the conversation.</T>}
            renderItem={({ item: p }) => (
              <View style={{ padding: 14, gap: 4, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider }}>
                <T semi accent size={12}>
                  {p.author.displayName} · {shortTime(p.at)}
                </T>
                <T>{p.body}</T>
              </View>
            )}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
            <TextInput
              accessibilityLabel="New post"
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={post}
              placeholder="Share something with the community"
              placeholderTextColor={colors.muted}
              selectionColor={fixed.accent}
              returnKeyType="send"
              maxLength={2000}
              style={[inputStyle(colors), { flex: 1, borderRadius: 22 }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Post" disabled={!draft.trim()} onPress={post} style={{ opacity: draft.trim() ? 1 : 0.45 }}>
              <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
                <Send size={20} color={fixed.onAccent} />
              </Grad>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      ) : community ? (
        <T muted style={{ padding: 16 }}>
          Join to read and write posts.
        </T>
      ) : null}
    </Screen>
  );
}
