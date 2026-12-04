import { useEffect, useState } from "react";
import { View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { T } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

type Row = { key: string; label: string; desc: string; min: number; enabled: boolean; unlocked: boolean };

/** My follower count and which features are open, with progress towards the locked ones. */
export default function Features() {
  const { token } = useSession();
  const { colors } = useTheme();
  const [d, setD] = useState<{ followers: number; gates: Row[] } | null>(null);
  useEffect(() => {
    api<{ followers: number; gates: Row[] }>("/me/features", { token })
      .then(setD)
      .catch(() => {});
  }, [token]);
  return (
    <SettingScreen title="Followers & features">
      {!d ? (
        <T muted>Loading…</T>
      ) : (
        <>
          <T muted>
            You have {d.followers} follower{d.followers === 1 ? "" : "s"}. Some features open automatically when you reach the number of followers set by the admins.
          </T>
          {d.gates.map((g) => {
            const pct = g.min ? Math.min(100, Math.round((d.followers / g.min) * 100)) : 100;
            return (
              <View key={g.key} style={{ gap: 4, padding: 14, borderRadius: 16, backgroundColor: colors.surface }}>
                <T semi>
                  {g.unlocked ? "✅" : g.enabled ? "🔒" : "⛔"} {g.label}
                </T>
                <T muted size={12}>
                  {g.desc}
                </T>
                {g.unlocked ? (
                  <T size={12}>Unlocked</T>
                ) : !g.enabled ? (
                  <T size={12}>Switched off by the admins right now</T>
                ) : (
                  <>
                    <View style={{ height: 8, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
                      <View style={{ width: `${pct}%`, height: "100%", backgroundColor: "#8b86ff" }} />
                    </View>
                    <T size={12}>
                      {d.followers} / {g.min} followers · {g.min - d.followers} more to unlock
                    </T>
                  </>
                )}
              </View>
            );
          })}
        </>
      )}
    </SettingScreen>
  );
}
