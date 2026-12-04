import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { Coins } from "lucide-react-native";
import { Button, T } from "@/components/ui";
import { api, type Wallet } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

/** Bottom sheet to send a gift (flower, diamond, crown…). Costs coins; free coins can be claimed every day. */
export default function GiftSheet({
  visible,
  onClose,
  toUserId,
  toName,
  conversationId,
  liveId,
  onSent,
}: {
  visible: boolean;
  onClose: () => void;
  toUserId: string;
  toName: string;
  conversationId?: string;
  liveId?: string;
  onSent?: () => void;
}) {
  const { colors } = useTheme();
  const { token } = useSession();
  const [w, setW] = useState<Wallet | null>(null);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    api<Wallet>("/wallet", { token })
      .then(setW)
      .catch(() => {});
  }, [visible, token]);

  async function send(giftId: string) {
    setBusy(true);
    setMsg("");
    try {
      const r = await api<{ coins: number }>("/gifts", { token, body: { toUserId, gift: giftId, qty, conversationId, liveId } });
      setW((x) => (x ? { ...x, coins: r.coins } : x));
      setMsg(`Sent to ${toName.split(" ")[0]}! 🎉`);
      onSent?.();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  async function claim() {
    try {
      const r = await api<{ coins: number; claimed: number }>("/wallet/daily", { token, body: {} });
      setW((x) => (x ? { ...x, coins: r.coins, canClaim: false } : x));
      setMsg(`+${r.claimed} free coins!`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={onClose}>
        <Pressable style={{ padding: 16, paddingBottom: 52, gap: 10, maxHeight: "80%", borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
          <T heavy size={18}>
            Send a gift to {toName.split(" ")[0]}
          </T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Coins size={16} color="#ffd36b" />
              <T heavy style={{ color: "#ffd36b" }}>
                {w?.coins ?? "…"} coins
              </T>
            </View>
            {w?.canClaim ? <Button kind="secondary" label={`Claim +${w.dailyCoins} free`} onPress={claim} /> : null}
            <View style={{ flexDirection: "row", gap: 6, marginLeft: "auto" }}>
              {[1, 5, 10].map((n) => (
                <Pressable key={n} accessibilityRole="button" onPress={() => setQty(n)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: qty === n ? "#6f86ff" : colors.divider, backgroundColor: qty === n ? "rgba(111,134,255,0.3)" : undefined }}>
                  <T size={13}>×{n}</T>
                </Pressable>
              ))}
            </View>
          </View>
          <ScrollView contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {w?.gifts.map((g) => {
              const cant = busy || (w.coins ?? 0) < g.cost * qty;
              return (
                <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={`Send ${g.name} for ${g.cost * qty} coins`} disabled={cant} onPress={() => send(g.id)} style={{ width: 78, alignItems: "center", paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface, opacity: cant ? 0.4 : 1 }}>
                  <T size={30}>{g.emoji}</T>
                  <T size={11} muted>
                    {g.name}
                  </T>
                  <T size={12} heavy style={{ color: "#ffd36b" }}>
                    {g.cost * qty}
                  </T>
                </Pressable>
              );
            })}
          </ScrollView>
          {msg ? (
            <T size={13} style={{ color: msg.startsWith("Sent") || msg.startsWith("+") ? fixed.online : "#ff9aa5" }}>
              {msg}
            </T>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
