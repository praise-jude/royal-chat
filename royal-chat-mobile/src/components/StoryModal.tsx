import { useEffect, useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Eye, Heart, Trash2, X } from "lucide-react-native";
import { Avatar, T } from "@/components/ui";
import { API_URL, BG_COLORS, ago, api, avatarUrl, timeLabel, type StatusGroup } from "@/lib/api";
import { useSession } from "@/lib/session";

type Viewer = { id: string; displayName: string; avatarV: number; at: string; likedAt: string | null };

/** Full-screen story viewer: coloured or photo statuses, likes, and (for your own) who saw it and when. */
export default function StoryModal({ group, onClose, onChanged }: { group: StatusGroup | null; onClose: () => void; onChanged: () => void }) {
  const { token } = useSession();
  const [i, setI] = useState(0);
  const [items, setItems] = useState(group?.statuses ?? []);
  const [viewers, setViewers] = useState<Viewer[] | null>(null);
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState("");
  const [sent, setSent] = useState("");
  const cur = items[Math.min(i, items.length - 1)];

  useEffect(() => {
    setItems(group?.statuses ?? []);
    setI(0);
    setViewers(null);
    setPaused(false);
  }, [group]);

  useEffect(() => {
    if (!group || !cur || group.mine || cur.viewed) return;
    api(`/updates/${cur.id}/view`, { token, body: {} })
      .then(onChanged)
      .catch(() => {});
  }, [group, cur, token, onChanged]);

  useEffect(() => {
    if (!group || paused || !cur) return;
    const t = setTimeout(() => (i < items.length - 1 ? setI(i + 1) : onClose()), Math.min(20000, 6000 + (cur.body?.length ?? 0) * 40));
    return () => clearTimeout(t);
  }, [group, i, items.length, paused, cur, onClose]);

  if (!group || !cur) return null;
  const colors = BG_COLORS[cur.photo ? "photo" : (cur.bg ?? "night")] ?? BG_COLORS.night;

  async function sendReply() {
    const text = reply.trim();
    if (!text || !cur) return;
    try {
      await api(`/updates/${cur.id}/reply`, { token, body: { text } });
      setReply("");
      setSent("Sent ✓");
    } catch (e) {
      setSent((e as Error).message);
    }
    setTimeout(() => setSent(""), 2500);
  }

  async function like() {
    const r = await api<{ liked: boolean; likes: number }>(`/updates/${cur.id}/like`, { token, method: cur.liked ? "DELETE" : "PUT" }).catch(() => null);
    if (r) setItems((xs) => xs.map((x) => (x.id === cur.id ? { ...x, liked: r.liked, likes: r.likes } : x)));
  }
  async function showViewers() {
    setPaused(true);
    const r = await api<{ viewers: Viewer[] }>(`/updates/${cur.id}/viewers`, { token }).catch(() => ({ viewers: [] as Viewer[] }));
    setViewers(r.viewers);
  }
  async function remove() {
    await api(`/updates/${cur.id}/photo`, { token, method: "DELETE" }).catch(() => {});
    onChanged();
    if (items.length <= 1) return onClose();
    setItems((xs) => xs.filter((x) => x.id !== cur.id));
    setI(0);
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <LinearGradient colors={colors} style={StyleSheet.absoluteFill} />
        {cur.photo ? <Image source={{ uri: `${API_URL}/api/updates/${cur.id}/photo`, headers: token ? { authorization: `Bearer ${token}` } : undefined }} resizeMode="contain" style={StyleSheet.absoluteFill} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Next status" style={StyleSheet.absoluteFill} onPress={() => (i < items.length - 1 ? setI(i + 1) : onClose())} onLongPress={() => setPaused(true)} onPressOut={() => !viewers && setPaused(false)}>
          <View style={{ flex: 1, justifyContent: cur.photo ? "flex-end" : "center", paddingHorizontal: 24, paddingTop: 110, paddingBottom: cur.photo ? 130 : 120 }}>
            {cur.body ? (
              // The text shrinks as it gets longer, and scrolls if it is still too tall, so the whole status can be read.
              <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
                <T heavy size={cur.photo ? 18 : cur.body.length <= 60 ? 28 : cur.body.length <= 140 ? 22 : cur.body.length <= 220 ? 19 : 17} style={{ color: "#fff", textAlign: "center", textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 10 }}>
                  {cur.body}
                </T>
              </ScrollView>
            ) : null}
          </View>
        </Pressable>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: 44, paddingHorizontal: 12 }} pointerEvents="box-none">
          <View style={{ flexDirection: "row", gap: 4, marginBottom: 10 }}>
            {items.map((x, k) => (
              <View key={x.id} style={{ flex: 1, height: 3, borderRadius: 3, backgroundColor: k <= i ? "#fff" : "rgba(255,255,255,0.3)" }} />
            ))}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Avatar initials={group.user.displayName.slice(0, 2).toUpperCase()} size={38} photo={group.user.avatarV ? { uri: avatarUrl(group.user.id, group.user.avatarV), token } : null} />
            <View style={{ flex: 1 }}>
              <T heavy style={{ color: "#fff" }}>
                {group.mine ? "Your status" : group.user.displayName}
                {items.length > 1 ? `  ·  ${i + 1} of ${items.length}` : ""}
              </T>
              <T size={12} style={{ color: "rgba(255,255,255,0.85)" }}>
                {timeLabel(cur.at)} · {ago(cur.at)}
              </T>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
              <X size={26} color="#fff" />
            </Pressable>
          </View>
        </View>
        <View style={{ position: "absolute", bottom: 40, left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
          {group.mine ? (
            <>
              <Pressable accessibilityRole="button" onPress={showViewers} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.5)" }}>
                <Eye size={18} color="#fff" />
                <T style={{ color: "#fff" }}>Seen by {cur.views}</T>
              </Pressable>
              <T style={{ color: "#fff" }}>
                ♥ {cur.likes}
              </T>
              <Pressable accessibilityRole="button" accessibilityLabel="Delete status" onPress={remove} style={{ marginLeft: "auto" }}>
                <Trash2 size={22} color="#fff" />
              </Pressable>
            </>
          ) : (
            <>
              <TextInput
                accessibilityLabel="Reply to this status"
                value={reply}
                onChangeText={setReply}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onSubmitEditing={sendReply}
                maxLength={1000}
                placeholder={sent || "Reply privately…"}
                placeholderTextColor="rgba(255,255,255,0.7)"
                style={{ flex: 1, minWidth: 0, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, color: "#fff", backgroundColor: "rgba(0,0,0,0.5)" }}
              />
            <Pressable accessibilityRole="button" accessibilityState={{ selected: cur.liked }} onPress={like} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, backgroundColor: cur.liked ? "#ff5a7a" : "rgba(0,0,0,0.5)" }}>
              <Heart size={20} color="#fff" fill={cur.liked ? "#fff" : "none"} />
              <T heavy style={{ color: "#fff" }}>
                {cur.liked ? "Liked" : "Like"} {cur.likes > 0 ? `· ${cur.likes}` : ""}
              </T>
            </Pressable>
            </>
          )}
        </View>
        {viewers ? (
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "60%", padding: 16, paddingBottom: 52, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: "#12163f" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
              <T heavy size={17}>
                Seen by {viewers.length}
              </T>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close list"
                onPress={() => {
                  setViewers(null);
                  setPaused(false);
                }}
              >
                <X size={22} color="#fff" />
              </Pressable>
            </View>
            <ScrollView>
              {viewers.length === 0 ? <T muted>No one has seen this yet.</T> : null}
              {viewers.map((v) => (
                <View key={v.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 }}>
                  <Avatar initials={v.displayName.slice(0, 2).toUpperCase()} size={38} photo={v.avatarV ? { uri: avatarUrl(v.id, v.avatarV), token } : null} />
                  <View style={{ flex: 1 }}>
                    <T semi>
                      {v.displayName} {v.likedAt ? "❤️" : ""}
                    </T>
                    <T muted size={12}>
                      {timeLabel(v.at)} · {ago(v.at)}
                    </T>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
