import { SettingScreen, ToggleRow, useFullMe } from "@/components/SettingScreen";
import { Pressable } from "react-native";
import { T } from "@/components/ui";

/** Notifications: previews, mute all, quiet hours. */
export default function Notifications() {
  const { me, msg, save } = useFullMe();
  if (!me) return <SettingScreen title="Notifications"><T muted>Loading…</T></SettingScreen>;
  const s = me.settings;
  const set = (p: Record<string, unknown>) => void save({ settings: { ...p, tzOffset: -new Date().getTimezoneOffset() } });
  return (
    <SettingScreen title="Notifications">
      <T muted size={13}>
        Choose how Royal Chat gets your attention.
      </T>
      <ToggleRow label="Show message previews" sub="Off: notifications just say “New message”." value={s.previews} onChange={(v) => set({ previews: v })} />
      <ToggleRow label="Mute all notifications" sub="Calls still ring unless you also turn this on." value={s.muteAll} onChange={(v) => set({ muteAll: v })} />
      <ToggleRow label="Quiet hours" sub={s.quietOn ? `No message notifications from ${s.quietFrom} to ${s.quietTo}.` : "Pause message notifications at night (22:00 to 07:00)."} value={s.quietOn} onChange={(v) => set({ quietOn: v, quietFrom: "22:00", quietTo: "07:00" })} />
      <T heavy style={{ marginTop: 10 }}>Calls</T>
      <ToggleRow label="Allow video calls" sub="Off: people can only voice-call you." value={(s as { videoCalls?: boolean }).videoCalls !== false} onChange={(v) => set({ videoCalls: v })} />
      <T muted size={13}>Who can call me</T>
      {([["everyone", "Everyone"], ["friends", "Friends only"], ["nobody", "Nobody"]] as const).map(([v, label]) => {
        const on = ((s as { callsFrom?: string }).callsFrom ?? "everyone") === v;
        return (
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => set({ callsFrom: v })} style={{ paddingVertical: 10 }}>
            <T semi>{on ? "● " : "○ "}{label}</T>
          </Pressable>
        );
      })}
      {msg ? <T>{msg}</T> : null}
    </SettingScreen>
  );
}
