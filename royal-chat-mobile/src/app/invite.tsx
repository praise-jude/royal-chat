import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { Button, T } from "@/components/ui";
import { SettingScreen } from "@/components/SettingScreen";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

/** Invite friends: share your link; you each get coins when they join. */
export default function Invite() {
  const { token } = useSession();
  const [d, setD] = useState<{ link: string; invited: number; earned: number; reward: number; cap: number } | null>(null);
  useEffect(() => {
    api<NonNullable<typeof d>>("/invite", { token })
      .then(setD)
      .catch(() => {});
  }, [token]);
  if (!d) return <SettingScreen title="Invite friends"><T muted>Loading…</T></SettingScreen>;
  return (
    <SettingScreen title="Invite friends">
      <T muted>
        When a friend signs up with your link you each get {d.reward} coins (up to {d.cap} friends).
      </T>
      <View style={{ padding: 14, gap: 4, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.08)" }}>
        <T muted size={12}>
          Your invite link
        </T>
        <T>{d.link}</T>
      </View>
      <Button label="Share my invite link" onPress={() => Share.share({ message: `Join me on Royal Chat! 👑 ${d.link}` })} />
      <T>
        <T heavy>{d.invited}</T> friend{d.invited === 1 ? "" : "s"} joined · <T heavy>{d.earned}</T> coins earned
      </T>
    </SettingScreen>
  );
}
