import { useToastState } from "@/lib/toast";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button, T } from "@/components/ui";
import { SettingScreen } from "@/components/SettingScreen";
import { api, timeLabel } from "@/lib/api";
import { useSession } from "@/lib/session";

type D = { premium: boolean; until: string | null; price: number; perks: string[]; coins: number };

/** Royal Premium, paid for with coins. */
export default function Premium() {
  const { token } = useSession();
  const [d, setD] = useState<D | null>(null);
  const [msg, setMsg] = useToastState();
  const load = useCallback(() => {
    api<D>("/premium", { token })
      .then(setD)
      .catch(() => {});
  }, [token]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  if (!d) return <SettingScreen title="Royal Premium"><T muted>Loading…</T></SettingScreen>;
  return (
    <SettingScreen title="Royal Premium">
      <View style={{ padding: 16, gap: 6, borderRadius: 20, backgroundColor: "rgba(255,211,107,0.15)", borderWidth: 1, borderColor: "rgba(255,211,107,0.4)" }}>
        <T heavy size={20}>
          👑 Royal Premium
        </T>
        {d.premium ? (
          <T heavy style={{ color: "#ffd36b" }}>
            Active until {timeLabel(d.until!)}
          </T>
        ) : (
          <T muted>Get more out of Royal Chat.</T>
        )}
        {d.perks.map((p) => (
          <T key={p}>• {p}</T>
        ))}
      </View>
      <T heavy style={{ color: "#ffd36b" }}>
        🪙 {d.coins} coins
      </T>
      <Button
        label={`${d.premium ? "Add 30 days" : "Get Premium"} · ${d.price} coins`}
        onPress={() =>
          api("/premium", { token, body: { months: 1 } })
            .then(() => {
              setMsg(d.premium ? "Premium extended by 30 days." : "Welcome to Royal Premium! 👑");
              load();
            })
            .catch((e) => setMsg((e as Error).message))
        }
      />
      {msg ? <T>{msg}</T> : null}
      <T muted size={13}>
        Premium is paid for with coins you earn (daily coins, gifts, invites). Card payments aren&apos;t available yet.
      </T>
    </SettingScreen>
  );
}
