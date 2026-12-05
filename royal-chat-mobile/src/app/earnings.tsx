import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { T } from "@/components/ui";
import { api, shortTime } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

type Data = {
  today: number;
  week: number;
  month: number;
  total: number;
  gifts: number;
  spent: number;
  supporters: { id: string; name: string; coins: number }[];
  history: { id: string; emoji: string; gift: string; qty: number; coins: number; from: string; where: string; at: string }[];
};
type Top = { id: string; name: string; coins: number }[];

/** Creator earnings: the gifts you received (in coins), your best supporters, your recent gift history, and the top supporters across the app. */
export default function Earnings() {
  const { token } = useSession();
  const { colors } = useTheme();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [period, setPeriod] = useState<"day" | "week">("week");
  const [top, setTop] = useState<Top | null>(null);
  useEffect(() => {
    api<Data>("/me/earnings", { token })
      .then(setD)
      .catch((e: Error) => setErr(e.message));
  }, [token]);
  useEffect(() => {
    let live = true;
    api<{ top: Top }>(`/gifts/board?period=${period}`, { token })
      .then((r) => live && setTop(r.top))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [period, token]);
  const medal = (i: number) => ["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`;
  const box = { flexBasis: "47%", flexGrow: 1, padding: 12, borderRadius: 14, backgroundColor: colors.surface } as const;
  return (
    <SettingScreen title="💎 Creator earnings">
      <T muted size={13}>
        Gifts people send you on your lives and profile, in Royal coins. Paying coins out as money is not switched on yet.
      </T>
      {err ? <T style={{ color: "#ff9aa5" }}>{err}</T> : null}
      {!d && !err ? <T muted>Loading…</T> : null}
      {d ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[
              ["Today", d.today],
              ["This week", d.week],
              ["This month", d.month],
              ["All time", d.total],
              ["Gifts received", d.gifts],
              ["Coins you gave", d.spent],
            ].map(([k, v]) => (
              <View key={k as string} style={box}>
                <T muted size={12}>{k as string}</T>
                <T heavy size={22}>{(v as number).toLocaleString()}</T>
              </View>
            ))}
          </View>
          <T heavy style={{ marginTop: 10 }}>Your best supporters this week</T>
          {d.supporters.length === 0 ? <T muted>No gifts yet this week. Go live and share it!</T> : null}
          {d.supporters.map((s, i) => (
            <View key={s.id} style={{ flexDirection: "row", gap: 8, paddingVertical: 3 }}>
              <T style={{ width: 28 }}>{medal(i)}</T>
              <T style={{ flex: 1 }} numberOfLines={1}>{s.name}</T>
              <T heavy>💎 {s.coins}</T>
            </View>
          ))}
          <T heavy style={{ marginTop: 10 }}>Gift history</T>
          {d.history.length === 0 ? <T muted>Nothing yet.</T> : null}
          {d.history.map((h) => (
            <View key={h.id} style={{ flexDirection: "row", gap: 8, paddingVertical: 4, alignItems: "center" }}>
              <T size={22}>{h.emoji}</T>
              <View style={{ flex: 1 }}>
                <T>{h.from} sent {h.qty > 1 ? `${h.qty} × ` : "a "}{h.gift}</T>
                <T muted size={12}>{h.where === "live" ? "On a live" : h.where === "chat" ? "In a chat" : "On your profile"} · {shortTime(h.at)}</T>
              </View>
              <T heavy>+{h.coins}</T>
            </View>
          ))}
        </>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
        <T heavy style={{ flex: 1 }}>Top supporters in Royal Chat</T>
        {(["day", "week"] as const).map((k) => (
          <Pressable key={k} accessibilityRole="button" onPress={() => setPeriod(k)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: period === k ? "#6f6cff" : "rgba(255,255,255,0.15)" }}>
            <T heavy size={13} style={{ color: "#fff" }}>{k === "day" ? "Today" : "Week"}</T>
          </Pressable>
        ))}
      </View>
      {top?.length === 0 ? <T muted>No gifts yet.</T> : null}
      {top?.map((s, i) => (
        <View key={s.id} style={{ flexDirection: "row", gap: 8, paddingVertical: 3 }}>
          <T style={{ width: 28 }}>{medal(i)}</T>
          <T style={{ flex: 1 }} numberOfLines={1}>{s.name}</T>
          <T heavy>💎 {s.coins}</T>
        </View>
      ))}
    </SettingScreen>
  );
}
