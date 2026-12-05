import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { T } from "@/components/ui";
import { api } from "@/lib/api";

export type LivePrefs = { liveSfx: boolean; liveMusic: boolean; liveEmojiAnim: boolean; liveGiftAnim: boolean; liveReduceMotion: boolean; liveHideChat: boolean; liveSaver: boolean };
export type HostSettings = { comments: boolean; reactions: boolean; gifts: boolean; guestInvites: boolean; slowSec: number; maxViewers: number; welcome: string; outro: string };
export type Sound = { id: string; slug: string | null; name: string; category: string };
const CATS: [string, string][] = [
  ["welcome", "Welcome"],
  ["celebrate", "Celebration"],
  ["gift", "Gifts"],
  ["interact", "Interaction"],
];

function Row({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 }}>
      <View style={{ width: 40, height: 22, borderRadius: 11, backgroundColor: on ? "#6f6cff" : "rgba(255,255,255,0.2)", justifyContent: "center" }}>
        <View style={{ position: "absolute", left: on ? 20 : 2, width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff" }} />
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ color: "#fff" }}>{label}</T>
        {sub ? (
          <T size={11} style={{ color: "rgba(255,255,255,0.65)" }}>
            {sub}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}
const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? "#6f6cff" : "rgba(255,255,255,0.15)" }}>
    <T size={12} heavy style={{ color: "#fff" }}>
      {label}
    </T>
  </Pressable>
);

/** Live settings on the phone: how I watch, the host's rules for the live, and the sound board. */
export default function LiveSettingsSheet(p: {
  host: boolean;
  liveId: string;
  token: string | null;
  settings: HostSettings | undefined;
  prefs: LivePrefs;
  onPrefs: (patch: Partial<LivePrefs>) => void;
  volume: number;
  onVolume: (v: number) => void;
  sounds: Sound[];
  onPlay: (id: string) => void;
  onToast: (m: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"host" | "watch" | "sounds">(p.host ? "host" : "watch");
  const s = p.settings;
  const save = (body: Record<string, unknown>) =>
    api(`/lives/${p.liveId}`, { token: p.token, body: { action: "settings", ...body } })
      .then(() => p.onToast("Saved ✓"))
      .catch((e: Error) => p.onToast(e.message));
  const play = (x: Sound) => {
    p.onPlay(x.id);
    if (p.host) void api(`/lives/${p.liveId}`, { token: p.token, body: { action: "sfx", id: x.slug ?? x.id } }).catch((e: Error) => p.onToast(e.message));
  };
  return (
    <View style={{ position: "absolute", left: 12, right: 12, bottom: 96, maxHeight: "62%", padding: 12, borderRadius: 18, backgroundColor: "rgba(10,10,40,0.97)", gap: 8, zIndex: 20 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <T heavy style={{ color: "#fff", flex: 1 }}>⚙ Live settings</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={p.onClose} hitSlop={10}>
          <T size={18} style={{ color: "#fff" }}>✕</T>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        {p.host ? <Chip label="Host controls" on={tab === "host"} onPress={() => setTab("host")} /> : null}
        <Chip label="My viewing" on={tab === "watch"} onPress={() => setTab("watch")} />
        <Chip label="Sounds" on={tab === "sounds"} onPress={() => setTab("sounds")} />
      </View>
      <ScrollView contentContainerStyle={{ gap: 4 }}>
        {tab === "host" && p.host && s ? (
          <>
            <Row label="Comments" sub="Off: only you can write in the chat." on={s.comments} onChange={(v) => void save({ comments: v })} />
            <Row label="Emoji reactions" on={s.reactions} onChange={(v) => void save({ reactions: v })} />
            <Row label="Gifts" on={s.gifts} onChange={(v) => void save({ gifts: v })} />
            <Row label="Guest invitations" on={s.guestInvites} onChange={(v) => void save({ guestInvites: v })} />
            <T size={12} style={{ color: "rgba(255,255,255,0.65)", marginTop: 6 }}>Slow mode (time between a viewer's comments)</T>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {[0, 5, 10, 30].map((n) => (
                <Chip key={n} label={n === 0 ? "Off" : `${n}s`} on={s.slowSec === n} onPress={() => void save({ slowSec: n })} />
              ))}
            </View>
            <T size={12} style={{ color: "rgba(255,255,255,0.65)", marginTop: 6 }}>Most people who can watch</T>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {[2, 4, 6, 8].map((n) => (
                <Chip key={n} label={String(n)} on={s.maxViewers === n} onPress={() => void save({ maxViewers: n })} />
              ))}
            </View>
          </>
        ) : null}
        {tab === "watch" ? (
          <>
            <Row label="Sound effects" on={p.prefs.liveSfx} onChange={(v) => p.onPrefs({ liveSfx: v })} />
            <Row label="Background music from the host" on={p.prefs.liveMusic} onChange={(v) => p.onPrefs({ liveMusic: v })} />
            <Row label="Floating emoji reactions" on={p.prefs.liveEmojiAnim} onChange={(v) => p.onPrefs({ liveEmojiAnim: v })} />
            <Row label="Gift animations" on={p.prefs.liveGiftAnim} onChange={(v) => p.onPrefs({ liveGiftAnim: v })} />
            <Row label="Reduce motion" on={p.prefs.liveReduceMotion} onChange={(v) => p.onPrefs({ liveReduceMotion: v })} />
            <Row label="Hide live comments" on={p.prefs.liveHideChat} onChange={(v) => p.onPrefs({ liveHideChat: v })} />
            <Row label="Data saver" sub="Skips extra animations." on={p.prefs.liveSaver} onChange={(v) => p.onPrefs({ liveSaver: v })} />
            <T size={11} style={{ color: "rgba(255,255,255,0.65)" }}>Saved on your account, so it follows you to every device.</T>
          </>
        ) : null}
        {tab === "sounds" ? (
          <>
            <T size={12} style={{ color: "rgba(255,255,255,0.65)" }}>Volume</T>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {[["Low", 0.3], ["Medium", 0.6], ["High", 1]].map(([l, v]) => (
                <Chip key={l as string} label={l as string} on={Math.abs(p.volume - (v as number)) < 0.05} onPress={() => p.onVolume(v as number)} />
              ))}
            </View>
            {CATS.map(([c, label]) => (
              <View key={c} style={{ gap: 4, marginTop: 6 }}>
                <T heavy size={13} style={{ color: "#fff" }}>{label}</T>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {p.sounds.filter((x) => x.category === c).map((x) => (
                    <Chip key={x.id} label={`▶ ${x.name}`} onPress={() => play(x)} />
                  ))}
                </View>
              </View>
            ))}
            <T size={11} style={{ color: "rgba(255,255,255,0.65)", marginTop: 6 }}>{p.host ? "As host, tapping a sound plays it for everyone watching (they can mute sound effects)." : "Tap to preview."}</T>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
