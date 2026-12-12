import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, TextInput, View } from "react-native";
import { Coins, Plus, Search, UserPlus } from "lucide-react-native";
import PostFeed from "@/components/PostFeed";
import StoryModal from "@/components/StoryModal";
import VerifiedBadge from "@/components/VerifiedBadge";
import { Avatar, Button, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { API_URL, ago, api, avatarUrl, money, type Person, type StatusGroup, type Wallet } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type FeedItem = { id: string; name: string; description: string; price: number | null; currency: string; photo: boolean; available: boolean; business: { name: string; category: string }; owner: Person; following: boolean };
type LiveItem = { id: string; title: string; host: { id: string; name: string; avatarV: number; verified: boolean }; viewers: number };

function Label({ children }: { children: string }) {
  return (
    <T heavy size={13} style={{ paddingTop: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>
      {children}
    </T>
  );
}

/** Member dashboard: your stories board, who is live, birthdays, and the catalogue feed. */
export default function Home() {
  const router = useRouter();
  const { colors } = useTheme();
  const { me, token } = useSession();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [groups, setGroups] = useState<StatusGroup[]>([]);
  const [lives, setLives] = useState<LiveItem[]>([]);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [bdays, setBdays] = useState<Person[]>([]);
  const [requests, setRequests] = useState(0);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [viewing, setViewing] = useState<StatusGroup | null>(null);
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"Posts" | "Shop">("Posts");

  const loadTop = useCallback(() => {
    api<Wallet>("/wallet", { token }).then(setWallet).catch(() => {});
    api<{ groups: StatusGroup[] }>("/updates", { token }).then((r) => setGroups(r.groups)).catch(() => {});
    api<{ lives: LiveItem[] }>("/lives", { token }).then((r) => setLives(r.lives)).catch(() => {});
    api<{ incoming: unknown[] }>("/friends", { token }).then((r) => setRequests(r.incoming.length)).catch(() => {});
    api<{ contacts: (Person & { birthdayToday: boolean })[] }>("/contacts", { token }).then((r) => setBdays(r.contacts.filter((c) => c.birthdayToday))).catch(() => {});
  }, [token]);
  const loadFeed = useCallback(() => {
    api<{ items: FeedItem[]; categories: string[] }>(`/feed/catalog?q=${encodeURIComponent(q.trim())}&category=${encodeURIComponent(cat)}`, { token })
      .then((r) => {
        setItems(r.items);
        setCats(r.categories);
      })
      .catch(() => {});
  }, [q, cat, token]);
  useFocusEffect(
    useCallback(() => {
      loadTop();
      const t = setInterval(loadTop, 15000);
      return () => clearInterval(t);
    }, [loadTop]),
  );
  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(loadFeed, q ? 300 : 0);
      return () => clearTimeout(t);
    }, [loadFeed, q]),
  );

  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const auth = token ? { authorization: `Bearer ${token}` } : undefined;

  async function claim() {
    try {
      const r = await api<{ coins: number; claimed: number }>("/wallet/daily", { token, body: {} });
      setWallet((w) => (w ? { ...w, coins: r.coins, canClaim: false } : w));
      setMsg(`+${r.claimed} free coins!`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  async function wish(b: Person) {
    const r = await api<{ id: string }>("/conversations", { token, body: { username: b.username } }).catch(() => null);
    if (r) router.push({ pathname: "/chat/[id]", params: { id: r.id, draft: `Happy birthday, ${b.displayName.split(" ")[0]}! 🎂🎉` } });
  }

  return (
    <Screen>
      <Header
        title="Home"
        right={
          <IconButton label="Friends" onPress={() => router.push("/friends")}>
            <UserPlus size={22} color={colors.accentText} strokeWidth={1.8} />
            {requests > 0 ? (
              <View style={{ position: "absolute", top: -2, right: -2, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: "#ff5468", alignItems: "center", justifyContent: "center" }}>
                <T heavy size={10} style={{ color: "#fff" }}>
                  {requests}
                </T>
              </View>
            ) : null}
          </IconButton>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ padding: 16, borderRadius: 22, gap: 6, backgroundColor: "rgba(111,134,255,0.22)", borderWidth: 1, borderColor: colors.divider }}>
          <T heavy size={22}>
            {hello}
            {me ? `, ${me.displayName.split(" ")[0]}` : ""} 👋
          </T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Coins size={16} color="#ffd36b" />
            <T heavy style={{ color: "#ffd36b" }}>
              {wallet?.coins ?? "…"} coins
            </T>
            {wallet?.canClaim ? <Button kind="secondary" label={`Claim +${wallet.dailyCoins}`} onPress={claim} /> : null}
            {msg ? <T size={13}>{msg}</T> : null}
          </View>
        </View>

        {bdays.length > 0 ? (
          <View style={{ padding: 14, borderRadius: 20, gap: 8, backgroundColor: "rgba(255,211,107,0.18)", borderWidth: 1, borderColor: "rgba(255,211,107,0.4)" }}>
            <T heavy size={16}>
              🎂 Birthdays today
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {bdays.map((b) => (
                <Button key={b.id} kind="secondary" label={`Wish ${b.displayName.split(" ")[0]}`} onPress={() => wish(b)} />
              ))}
            </View>
          </View>
        ) : null}

        <Label>Stories</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          <Pressable accessibilityRole="button" onPress={() => (mine ? setViewing(mine) : router.push("/(tabs)/updates"))} style={{ width: 84, alignItems: "center", gap: 4 }}>
            {mine ? (
              <Avatar initials={mine.user.displayName.slice(0, 2).toUpperCase()} size={60} ring="seen" photo={mine.user.avatarV ? { uri: avatarUrl(mine.user.id, mine.user.avatarV), token } : null} />
            ) : (
              <View style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderStyle: "dashed", borderColor: "#6f86ff", alignItems: "center", justifyContent: "center" }}>
                <Plus size={22} color={colors.accentText} />
              </View>
            )}
            <T size={12} semi numberOfLines={1}>
              {mine ? "My story" : "Add story"}
            </T>
          </Pressable>
          {others.map((g) => {
            const fresh = g.statuses.some((s) => !s.viewed);
            return (
              <Pressable key={g.user.id} accessibilityRole="button" accessibilityLabel={`${g.user.displayName}'s story`} onPress={() => setViewing(g)} style={{ width: 84, alignItems: "center", gap: 4 }}>
                <Avatar initials={g.user.displayName.slice(0, 2).toUpperCase()} size={60} ring={fresh ? "new" : "seen"} photo={g.user.avatarV ? { uri: avatarUrl(g.user.id, g.user.avatarV), token } : null} />
                <T size={12} semi numberOfLines={1}>
                  {g.user.displayName.split(" ")[0]}
                </T>
                <T size={10} muted>
                  {ago(g.statuses[g.statuses.length - 1].at)}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
        {others.length === 0 ? (
          <T muted size={13}>
            Stories from people you chat with, friends and people you follow show up here.
          </T>
        ) : null}

        {lives.length > 0 ? (
          <>
            <Label>Live now</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {lives.map((l) => (
                <Pressable key={l.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/live/[id]", params: { id: l.id, host: "0" } })} style={{ width: 84, alignItems: "center", gap: 4 }}>
                  <Avatar initials={l.host.name.slice(0, 2).toUpperCase()} size={60} ring="new" photo={l.host.avatarV ? { uri: avatarUrl(l.host.id, l.host.avatarV), token } : null} />
                  <T size={12} semi numberOfLines={1}>
                    {l.host.name.split(" ")[0]}
                  </T>
                  <T size={11} heavy style={{ color: "#22c55e" }}>
                    ● LIVE{l.viewers > 0 ? ` · ${l.viewers}` : ""}
                  </T>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}

        <View style={{ flexDirection: "row", alignSelf: "center", gap: 4, padding: 4, borderRadius: 999, backgroundColor: colors.surface }}>
          {(["Posts", "Shop"] as const).map((t) => (
            <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={{ paddingHorizontal: 28, paddingVertical: 8, borderRadius: 999, backgroundColor: tab === t ? fixed.accent : "transparent" }}>
              <T semi style={tab === t ? { color: fixed.onAccent } : undefined}>
                {t}
              </T>
            </Pressable>
          ))}
        </View>

        {tab === "Posts" ? (
          <PostFeed />
        ) : (
          <>
            <Label>Catalogue feed</Label>
            <View style={{ justifyContent: "center" }}>
              <Search size={16} color={colors.muted} style={{ position: "absolute", left: 14, zIndex: 1 }} />
              <TextInput accessibilityLabel="Search the catalogue" value={q} onChangeText={setQ} placeholder="Search products, services and shops" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={[inputStyle(colors), { paddingLeft: 38 }]} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {["", ...cats].map((c) => (
                <Pressable key={c || "all"} accessibilityRole="button" onPress={() => setCat(c)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: cat === c ? "#6f86ff" : colors.divider, backgroundColor: cat === c ? "rgba(111,134,255,0.3)" : undefined }}>
                  <T size={13}>{c || "All"}</T>
                </Pressable>
              ))}
            </ScrollView>
            {items.length === 0 ? (
              <T muted>No products yet. Businesses can add theirs in Settings → Royal Business on the website.</T>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {items.map((it) => (
                  <Pressable key={it.id} accessibilityRole="button" accessibilityLabel={`${it.name} from ${it.business.name}`} onPress={() => router.push({ pathname: "/member/[id]", params: { id: it.owner.id } })} style={{ width: "48%", borderRadius: 18, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, opacity: it.available ? 1 : 0.6 }}>
                    <View style={{ aspectRatio: 1.1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" }}>
                      {it.photo ? <Image source={{ uri: `${API_URL}/api/catalog/${it.id}/photo`, headers: auth }} style={{ width: "100%", height: "100%" }} /> : <T size={36}>🛍️</T>}
                    </View>
                    <View style={{ padding: 10, gap: 2 }}>
                      <T semi numberOfLines={1}>
                        {it.name}
                      </T>
                      <T heavy style={{ color: "#ffd36b" }}>
                        {money(it.price, it.currency)}
                      </T>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <T muted size={12} numberOfLines={1} style={{ flexShrink: 1 }}>
                          {it.business.name}
                        </T>
                        {it.owner.verified ? <VerifiedBadge size={12} /> : null}
                      </View>
                      {!it.available ? (
                        <T muted size={11}>
                          Sold out
                        </T>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <StoryModal group={viewing} onClose={() => { setViewing(null); loadTop(); }} onChanged={loadTop} />
    </Screen>
  );
}
