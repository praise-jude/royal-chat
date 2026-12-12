import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import OminetIcon from "@/components/OminetIcon";
import VerifiedBadge from "@/components/VerifiedBadge";
import { Avatar, Button, T, inputStyle } from "@/components/ui";
import { API_URL, ago, api, avatarUrl, initials } from "@/lib/api";
import type { OminetName } from "@/lib/ominet-icons";
import { POST_REACTIONS, REPORT_REASONS, mergeFirstPage, withReaction, type FeedPost, type PostAuthor, type PostCard, type PostComment, type ReactionKind } from "@/lib/posts";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type Picked = { uri: string; type: string };

/** Sends a post: a picture goes as the request body with the words in a header, anything else as JSON. */
async function publish(token: string | null, text: string, photo: Picked | null, repostOf?: number) {
  if (!photo) return api<{ post: FeedPost; warning?: string }>("/posts", { token, body: { body: text, repostOf } });
  const blob = await (await fetch(photo.uri)).blob();
  const res = await fetch(`${API_URL}/api/posts`, { method: "POST", headers: { "content-type": photo.type, "x-body": encodeURIComponent(text), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: blob });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error ?? "Upload failed.");
  return d as { post: FeedPost; warning?: string };
}

function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ gap: 10, padding: 14, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider }}>{children}</View>;
}

/** A bottom sheet that stays above the keyboard. */
function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)" }} onPress={onClose} />
        <View style={{ maxHeight: "75%", padding: 16, paddingBottom: 40, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>{children}</View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Face({ author, size }: { author: Omit<PostAuthor, "username">; size: number }) {
  const { token } = useSession();
  return <Avatar initials={initials(author.displayName)} size={size} photo={author.avatarV ? { uri: avatarUrl(author.id, author.avatarV), token } : null} />;
}

function Who({ post }: { post: PostCard }) {
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/member/[id]", params: { id: post.author.id } })} style={{ flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 }}>
      <Face author={post.author} size={40} />
      <View style={{ flexShrink: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <T heavy numberOfLines={1} style={{ flexShrink: 1 }}>
            {post.author.displayName}
          </T>
          {post.author.verified ? <VerifiedBadge size={13} /> : null}
        </View>
        <T muted size={12}>
          {ago(post.at)}
        </T>
      </View>
    </Pressable>
  );
}

function Content({ post }: { post: PostCard }) {
  const { token } = useSession();
  return (
    <>
      {post.body ? <T>{post.body}</T> : null}
      {post.photo ? (
        <Image
          accessibilityLabel={post.body || `Picture from ${post.author.displayName}`}
          source={{ uri: `${API_URL}/api/posts/${post.id}/photo`, headers: token ? { authorization: `Bearer ${token}` } : undefined }}
          resizeMode="cover"
          style={{ width: "100%", aspectRatio: 1.1, borderRadius: 16, backgroundColor: "rgba(0,0,20,0.25)" }}
        />
      ) : null}
    </>
  );
}

function Action({ icon, label, on, onPress, onLongPress, disabled }: { icon: OminetName; label: string; on?: boolean; onPress: () => void; onLongPress?: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      accessibilityHint={onLongPress ? "Hold to choose a reaction" : undefined}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      style={({ pressed }) => ({ flex: 1, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] })}
    >
      <LinearGradient
        colors={on ? ["rgba(74,108,255,0.24)", "rgba(138,77,255,0.24)"] : ["transparent", "transparent"]}
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40, borderRadius: 999 }}
      >
        <OminetIcon name={icon} size={20} variant={on ? "branded" : "outline"} />
        <T semi size={13} style={on ? { color: colors.accentText } : undefined}>
          {label}
        </T>
      </LinearGradient>
    </Pressable>
  );
}

function Comments({ postId, visible, onClose, onCount }: { postId: number; visible: boolean; onClose: () => void; onCount: (n: number) => void }) {
  const { colors } = useTheme();
  const { token } = useSession();
  const [list, setList] = useState<PostComment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function load() {
    const r = await api<{ comments: PostComment[] }>(`/posts/${postId}/comments`, { token });
    setList(r.comments);
    onCount(r.comments.length);
  }
  const fail = (e: unknown) => setNote((e as Error).message);

  async function add() {
    setBusy(true);
    try {
      const r = await api<{ warning?: string }>(`/posts/${postId}/comments`, { token, body: { body: text.trim() } });
      setText("");
      setNote(r.warning ?? "");
      await load();
    } catch (e) {
      fail(e);
    }
    setBusy(false);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onShow={() => void load().catch(fail)}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable accessibilityLabel="Close comments" style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)" }} onPress={onClose} />
        <View style={{ maxHeight: "75%", padding: 16, paddingBottom: 40, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
          <T heavy size={17}>
            Comments
          </T>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
            {list === null ? <T muted>Loading comments…</T> : null}
            {list?.length === 0 ? <T muted>No comments yet.</T> : null}
            {list?.map((c) => (
              <View key={c.id} style={{ flexDirection: "row", gap: 8 }}>
                <Face author={c.author} size={32} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ padding: 10, borderRadius: 16, backgroundColor: colors.surfaceStrong }}>
                    <T heavy size={13}>
                      {c.author.displayName}
                    </T>
                    <T size={14}>{c.body}</T>
                  </View>
                  <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 10 }}>
                    <T muted size={12}>
                      {ago(c.at)}
                    </T>
                    {c.mine ? (
                      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void api(`/posts/${postId}/comments/${c.id}`, { token, method: "DELETE" }).then(load).catch(fail)}>
                        <T semi muted size={12}>
                          Delete
                        </T>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>
          {note ? <T size={13}>{note}</T> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TextInput accessibilityLabel="Write a comment" value={text} onChangeText={setText} maxLength={1000} placeholder="Write a comment…" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={[inputStyle(colors), { flex: 1, borderRadius: 22 }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="Send comment" disabled={busy || !text.trim()} onPress={add} style={{ opacity: busy || !text.trim() ? 0.45 : 1 }}>
              <LinearGradient colors={fixed.grad} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}>
                <OminetIcon name="send" size={20} color="#fff" />
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function PostItem({ post, onChange, onRefresh, onNote }: { post: FeedPost; onChange: (p: FeedPost) => void; onRefresh: () => void; onNote: (m: string) => void }) {
  const { colors } = useTheme();
  const { token } = useSession();
  const [picker, setPicker] = useState(false);
  const [comments, setComments] = useState(false);
  const [sheet, setSheet] = useState<"" | "menu" | "report" | "repost" | "quote">("");
  const [quote, setQuote] = useState("");
  // What a repost button acts on: a plain repost stands for its original.
  const plain = !!post.repost && !post.body;
  const targetId = plain ? (post.repost?.original?.id ?? null) : post.id;
  const total = Object.values(post.reactions).reduce((a, b) => a + b, 0);
  const top = Object.entries(post.reactions)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const current = POST_REACTIONS.find((r) => r.kind === post.myReaction);

  const run = async (work: () => Promise<unknown>, ok = "") => {
    setSheet("");
    try {
      await work();
      onNote(ok);
    } catch (e) {
      onNote((e as Error).message);
    }
    onRefresh();
  };
  function react(kind: string | null) {
    setPicker(false);
    onChange(withReaction(post, kind));
    void api(`/posts/${post.id}/reaction`, { token, method: "PUT", body: { kind } }).catch((e) => {
      onNote((e as Error).message);
      onRefresh();
    });
  }
  const remove = () =>
    Alert.alert("Delete this post?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void run(() => api(`/posts/${post.id}`, { token, method: "DELETE" }), "Post deleted.") },
    ]);
  const option = (icon: OminetName, label: string, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: pressed ? colors.surfaceStrong : "transparent" })}>
      <OminetIcon name={icon} size={22} color={colors.accentText} />
      <T semi>{label}</T>
    </Pressable>
  );

  return (
    <Card>
      {post.repost ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <OminetIcon name="repost" size={15} color={colors.muted} />
          <T muted size={13}>
            {post.mine ? "You" : post.author.displayName} reposted
          </T>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Who post={post} />
        <Pressable accessibilityRole="button" accessibilityLabel="Post options" hitSlop={10} onPress={() => setSheet("menu")} style={{ width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
          <OminetIcon name="more" size={20} color={colors.muted} />
        </Pressable>
      </View>

      {post.hidden ? (
        <T size={13} style={{ color: "#ff6b7a" }}>
          Hidden while our safety team reviews it. Only you can see it.
        </T>
      ) : null}
      {plain ? null : <Content post={post} />}
      {post.repost ? (
        <View style={{ gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.divider }}>
          {post.repost.original ? (
            <>
              <Who post={post.repost.original} />
              <Content post={post.repost.original} />
            </>
          ) : (
            <T muted>This post is no longer available.</T>
          )}
        </View>
      ) : null}

      {total > 0 || post.comments > 0 || post.reposts > 0 ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
            {top.map(([kind]) => (
              <OminetIcon key={kind} name={kind as ReactionKind} variant="branded" size={17} />
            ))}
            {total > 0 ? (
              <T muted size={13} style={{ marginLeft: 4 }}>
                {total}
              </T>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" onPress={() => setComments(true)}>
            <T muted size={13}>
              {[post.comments ? `${post.comments} ${post.comments === 1 ? "comment" : "comments"}` : "", post.reposts ? `${post.reposts} ${post.reposts === 1 ? "repost" : "reposts"}` : ""].filter(Boolean).join(" · ")}
            </T>
          </Pressable>
        </View>
      ) : null}

      {picker ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", padding: 6, borderRadius: 999, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.divider }}>
          {POST_REACTIONS.map((r) => (
            <Pressable key={r.kind} accessibilityRole="button" accessibilityLabel={r.label} accessibilityState={{ selected: post.myReaction === r.kind }} onPress={() => react(post.myReaction === r.kind ? null : r.kind)} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: post.myReaction === r.kind ? "rgba(111,108,255,0.3)" : "transparent", transform: [{ scale: pressed ? 1.3 : 1 }] })}>
              <OminetIcon name={r.kind} size={26} variant={post.myReaction === r.kind ? "branded" : "outline"} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.divider }}>
        <Action icon={current?.kind ?? "like"} label={current?.label ?? "Like"} on={!!current} onPress={() => (picker ? setPicker(false) : react(post.myReaction ? null : "like"))} onLongPress={() => setPicker(true)} />
        <Action icon="comment" label="Comment" onPress={() => setComments(true)} />
        <Action icon="repost" label={post.reposted ? "Reposted" : "Repost"} on={post.reposted} disabled={!targetId} onPress={() => setSheet("repost")} />
      </View>

      <Comments postId={post.id} visible={comments} onClose={() => setComments(false)} onCount={(n) => n !== post.comments && onChange({ ...post, comments: n })} />

      <Sheet visible={!!sheet} onClose={() => setSheet("")}>
        {sheet === "menu" ? (post.mine ? option("error", "Delete post", () => { setSheet(""); remove(); }) : option("warning", "Report post", () => setSheet("report"))) : null}
        {sheet === "report" ? (
          <>
            <T heavy size={16}>
              Why are you reporting it?
            </T>
            {REPORT_REASONS.map((reason) =>
              option("warning", reason, () => void run(() => api("/reports", { token, body: { userId: post.author.id, reason, details: `Post #${post.id}: ${post.body.slice(0, 400)}` } }), "Thanks. Our team will take a look.")),
            )}
          </>
        ) : null}
        {sheet === "repost" && targetId ? (
          <>
            {post.reposted
              ? option("error", "Undo repost", () => void run(() => api(`/posts?repostOf=${targetId}`, { token, method: "DELETE" }), "Repost removed."))
              : option("repost", "Repost now", () => void run(() => publish(token, "", null, targetId), "Reposted."))}
            {option("writing", "Repost with your words", () => setSheet("quote"))}
          </>
        ) : null}
        {sheet === "quote" && targetId ? (
          <>
            <TextInput accessibilityLabel="Your words" autoFocus multiline value={quote} onChangeText={setQuote} maxLength={2000} placeholder="Add your words…" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={[inputStyle(colors), { minHeight: 80, textAlignVertical: "top" }]} />
            <Button
              label="Repost"
              disabled={!quote.trim()}
              onPress={() =>
                void run(async () => {
                  await publish(token, quote.trim(), null, targetId);
                  setQuote("");
                }, "Reposted.")
              }
            />
          </>
        ) : null}
      </Sheet>
    </Card>
  );
}

/** Every member's posts, newest first, with a box to write one. */
export default function PostFeed() {
  const { colors } = useTheme();
  const { token } = useSession();
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [end, setEnd] = useState(false);
  const [note, setNote] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<{ posts: FeedPost[] }>("/posts", { token })
      .then((r) => setPosts((old) => mergeFirstPage(old ?? [], r.posts)))
      .catch((e) => setNote((e as Error).message));
  }, [token]);
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 20000);
      return () => clearInterval(t);
    }, [load]),
  );

  async function pick() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setNote("Allow photo access in Settings to add a picture.");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    const a = r.canceled ? null : r.assets[0];
    if (a) setPhoto({ uri: a.uri, type: a.mimeType ?? "image/jpeg" });
  }

  async function post() {
    setBusy(true);
    try {
      const r = await publish(token, text.trim(), photo);
      setPosts((old) => [r.post, ...(old ?? [])]);
      setText("");
      setPhoto(null);
      setNote(r.warning ?? "");
    } catch (e) {
      setNote((e as Error).message);
    }
    setBusy(false);
  }

  async function more() {
    const last = posts?.[posts.length - 1];
    if (!last) return;
    try {
      const r = await api<{ posts: FeedPost[] }>(`/posts?before=${last.id}`, { token });
      setPosts((old) => [...(old ?? []), ...r.posts]);
      if (r.posts.length < 20) setEnd(true);
    } catch (e) {
      setNote((e as Error).message);
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <Card>
        <TextInput accessibilityLabel="Write a post" multiline value={text} onChangeText={setText} maxLength={2000} placeholder="What's on your mind?" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={[inputStyle(colors), { minHeight: 64, textAlignVertical: "top" }]} />
        {photo ? <Image source={{ uri: photo.uri }} style={{ width: "100%", aspectRatio: 1.4, borderRadius: 16 }} /> : null}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Pressable accessibilityRole="button" onPress={() => (photo ? setPhoto(null) : void pick())} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, padding: 8, transform: [{ scale: pressed ? 0.92 : 1 }] })}>
            <OminetIcon name={photo ? "error" : "image"} size={20} color={colors.accentText} />
            <T semi size={13}>
              {photo ? "Remove picture" : "Photo"}
            </T>
          </Pressable>
          <Button label={busy ? "Posting…" : "Post"} disabled={busy || (!text.trim() && !photo)} onPress={post} style={{ minWidth: 100 }} />
        </View>
      </Card>
      {note ? (
        <T muted size={13}>
          {note}
        </T>
      ) : null}
      {posts === null ? <T muted>Loading posts…</T> : null}
      {posts?.length === 0 ? <T muted>No posts yet. Be the first to share something.</T> : null}
      {posts?.map((p) => (
        <PostItem key={p.id} post={p} onNote={setNote} onRefresh={load} onChange={(next) => setPosts((old) => old?.map((x) => (x.id === next.id ? next : x)) ?? null)} />
      ))}
      {posts && posts.length >= 20 && !end ? <Button kind="secondary" label="Show more" onPress={more} /> : null}
    </View>
  );
}
