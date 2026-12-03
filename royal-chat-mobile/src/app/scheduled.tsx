import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { T } from "@/components/ui";
import { api, timeLabel } from "@/lib/api";
import { useSession } from "@/lib/session";

type S = { id: number; body: string; at: string; status: string; error: string | null; chat: string };

/** Scheduled messages waiting to be sent. */
export default function Scheduled() {
  const { token } = useSession();
  const [items, setItems] = useState<S[] | null>(null);
  const load = useCallback(() => {
    api<{ scheduled: S[] }>("/scheduled", { token })
      .then((r) => setItems(r.scheduled))
      .catch(() => setItems([]));
  }, [token]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  return (
    <SettingScreen title="Scheduled">
      <T muted size={13}>
        In any chat, write a message and tap the clock next to send to choose when it goes out.
      </T>
      {items?.length === 0 ? <T muted>Nothing scheduled.</T> : null}
      {items?.map((s) => (
        <View key={s.id} style={{ padding: 12, gap: 2, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)" }}>
          <T semi>⏰ To {s.chat}</T>
          <T>{s.body}</T>
          <T muted size={12}>
            {s.status === "pending" ? `Sends ${timeLabel(s.at)}` : s.status === "sent" ? "Sent" : `Failed: ${s.error ?? "couldn't send"}`}
          </T>
          {s.status === "pending" ? (
            <Pressable accessibilityRole="button" onPress={() => api(`/scheduled/${s.id}`, { token, method: "DELETE" }).then(load)} style={{ alignSelf: "flex-start", paddingTop: 4 }}>
              <T style={{ color: "#ff9aa5" }}>Cancel</T>
            </Pressable>
          ) : null}
        </View>
      ))}
    </SettingScreen>
  );
}
