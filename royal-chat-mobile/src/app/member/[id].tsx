import { useLocalSearchParams, useRouter } from "expo-router";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useCallback, useEffect, useState } from "react";
import { Alert, Image, Linking, Pressable, ScrollView, View } from "react-native";
import { ArrowLeft, MessageCircle, Pause, Play } from "lucide-react-native";
import GiftSheet from "@/components/GiftSheet";
import VerifiedBadge from "@/components/VerifiedBadge";
import { Avatar, Button, Header, IconButton, Screen, T } from "@/components/ui";
import { API_URL, api, avatarUrl, money, type Biz, type CatalogItem, type PublicProfile } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

const REASONS = ["Spam", "Harassment", "Scam or fraud", "Inappropriate content", "Fake account", "Other"];

function Song({ id, title, token }: { id: string; title: string; token: string | null }) {
  const player = useAudioPlayer({ uri: `${API_URL}/api/users/${id}/music`, headers: token ? { authorization: `Bearer ${token}` } : undefined });
  const status = useAudioPlayerStatus(player);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? "Pause song" : "Play song"} onPress={() => (status.playing ? player.pause() : player.play())} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)" }}>
      {status.playing ? <Pause size={22} color="#fff" /> : <Play size={22} color="#fff" />}
      <T semi style={{ flex: 1 }}>
        🎵 {title}
      </T>
    </Pressable>
  );
}

export default function MemberProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [p, setP] = useState<PublicProfile | null>(null);
  const [biz, setBiz] = useState<{ business: Biz | null; items?: CatalogItem[] } | null>(null);
  const [err, setErr] = useState("");
  const [gift, setGift] = useState(false);

  const load = useCallback(() => {
    api<{ business: Biz | null; items?: CatalogItem[] }>(`/users/${id}/business`, { token })
      .then(setBiz)
      .catch(() => {});
    api<PublicProfile>(`/users/${id}/profile`, { token })
      .then(setP)
      .catch((e) => setErr((e as Error).message));
  }, [id, token]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function message(text?: string) {
    if (!p) return;
    try {
      const r = await api<{ id: string }>("/conversations", { token, body: { username: p.username } });
      router.push({ pathname: "/chat/[id]", params: { id: r.id, draft: text ?? "" } });
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function friend() {
    if (!p) return;
    try {
      if (p.friend === "none") await api("/friends", { token, body: { toUserId: p.id } });
      else if (p.friend === "received") await api(`/friends/${p.id}`, { token, method: "PUT", body: { action: "accept" } });
      else await api(`/friends/${p.id}`, { token, method: "DELETE" });
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function follow() {
    if (!p) return;
    try {
      await api(`/follow/${p.id}`, { token, method: p.iFollow ? "DELETE" : "PUT" });
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  function report() {
    if (!p) return;
    Alert.alert("Report this person", "Why are you reporting them?", [
      ...REASONS.slice(0, 5).map((r) => ({
        text: r,
        onPress: () =>
          api("/reports", { token, body: { userId: p.id, reason: r } })
            .then(() => Alert.alert("Thanks", "The admins will look into it."))
            .catch((e) => setErr((e as Error).message)),
      })),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }

  const friendLabel = !p ? "" : p.friend === "friends" ? "Friends ✓" : p.friend === "sent" ? "Request sent (cancel)" : p.friend === "received" ? "Accept request" : "Add friend";
  const auth = token ? { authorization: `Bearer ${token}` } : undefined;

  return (
    <Screen>
      <Header
        title="Profile"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        {err ? <T style={{ color: "#ff9aa5" }}>{err}</T> : null}
        {p ? (
          <>
            <View style={{ alignItems: "center", gap: 6 }}>
              <Avatar initials={p.displayName.slice(0, 2).toUpperCase()} size={104} photo={p.avatarV ? { uri: avatarUrl(p.id, p.avatarV), token } : null} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <T heavy size={22}>
                  {p.displayName}
                </T>
                {p.verified ? <VerifiedBadge size={20} /> : null}
              </View>
              <T muted>
                @{p.username}
                {p.gender === "male" ? " · ♂" : p.gender === "female" ? " · ♀" : ""}
                {p.premium ? " · 👑 Premium" : ""}
              </T>
              {p.about ? <T style={{ textAlign: "center" }}>{p.about}</T> : null}
              {p.birthday ? (
                <T muted size={13}>
                  {p.birthdayToday ? "🎂 Birthday today! " : "🎂 "}
                  {new Date(`2000-${p.birthday}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })}
                </T>
              ) : null}
              <T muted size={13}>
                {p.followers} follower{p.followers === 1 ? "" : "s"} · {p.following} following
              </T>
              {p.liveId ? <Button label="🟢 Watch live now" onPress={() => router.push({ pathname: "/live/[id]", params: { id: p.liveId!, host: "0" } })} /> : null}
            </View>

            {!p.me ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                <Button label="Message" onPress={() => message()} style={{ minWidth: 120 }} />
                <Button kind={p.iFollow ? "secondary" : "primary"} label={p.iFollow ? "Following ✓" : "Follow"} onPress={follow} style={{ minWidth: 120 }} />
                <Button kind="secondary" label={friendLabel} onPress={friend} style={{ minWidth: 120 }} />
                <Button kind="secondary" label="🎁 Send a gift" onPress={() => setGift(true)} style={{ minWidth: 120 }} />
              </View>
            ) : null}

            {biz?.business ? (
              <View style={{ padding: 14, borderRadius: 18, gap: 4, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: colors.divider }}>
                <T muted size={12}>
                  🏪 Business · {biz.business.category}
                </T>
                <T heavy size={17}>
                  {biz.business.name}
                </T>
                {biz.business.description ? <T>{biz.business.description}</T> : null}
                {biz.business.address ? (
                  <T muted size={13}>
                    📍 {biz.business.address}
                  </T>
                ) : null}
                {biz.business.hours ? (
                  <T muted size={13}>
                    🕒 {biz.business.hours}
                  </T>
                ) : null}
                {biz.business.website ? (
                  <Pressable accessibilityRole="link" onPress={() => Linking.openURL(biz.business!.website)}>
                    <T style={{ color: "#9fb1ff" }}>{biz.business.website}</T>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {biz?.business && (biz.items?.length ?? 0) > 0 ? (
              <View style={{ gap: 8 }}>
                <T muted heavy size={13}>
                  CATALOGUE
                </T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                  {biz.items!.map((it) => (
                    <View key={it.id} style={{ width: "47%", padding: 10, gap: 4, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, opacity: it.available ? 1 : 0.6 }}>
                      <View style={{ aspectRatio: 1, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" }}>
                        {it.photo ? <Image source={{ uri: `${API_URL}/api/catalog/${it.id}/photo`, headers: auth }} style={{ width: "100%", height: "100%" }} /> : <T size={32}>🛍️</T>}
                      </View>
                      <T semi numberOfLines={1}>
                        {it.name}
                      </T>
                      <T heavy style={{ color: "#ffd36b" }}>
                        {money(it.price, it.currency)}
                      </T>
                      {!it.available ? (
                        <T muted size={12}>
                          Sold out
                        </T>
                      ) : !p.me ? (
                        <Pressable accessibilityRole="button" onPress={() => message(`Hi! I'm interested in “${it.name}” (${money(it.price, it.currency)}). Is it available?`)} style={{ paddingVertical: 6, borderRadius: 10, alignItems: "center", backgroundColor: "rgba(111,134,255,0.3)" }}>
                          <T size={12} semi>
                            <MessageCircle size={12} color="#fff" /> Ask about this
                          </T>
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {p.gifts.length > 0 ? (
              <View style={{ gap: 6 }}>
                <T muted heavy size={13}>
                  GIFTS RECEIVED
                </T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  {p.gifts.map((g) => (
                    <T key={g.id} size={20}>
                      {g.emoji} <T heavy size={14}>{g.count}</T>
                    </T>
                  ))}
                </View>
              </View>
            ) : null}
            {p.music ? <Song id={p.id} title={p.music.title} token={token} /> : null}
            {p.gallery.length > 0 ? (
              <View style={{ gap: 6 }}>
                <T muted heavy size={13}>
                  PICTURES
                </T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {p.gallery.map((g) => (
                    <Image key={g.id} source={{ uri: `${API_URL}/api/gallery/${g.id}`, headers: auth }} style={{ width: "32%", aspectRatio: 1, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.06)" }} />
                  ))}
                </View>
              </View>
            ) : null}
            {!p.me ? (
              <Pressable accessibilityRole="button" onPress={report} style={{ alignSelf: "center", padding: 8 }}>
                <T muted size={13}>
                  🚩 Report
                </T>
              </Pressable>
            ) : null}
            {p && !p.me ? <GiftSheet visible={gift} onClose={() => setGift(false)} toUserId={p.id} toName={p.displayName} onSent={load} /> : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}


