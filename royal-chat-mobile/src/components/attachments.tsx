import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { Alert, Image, Pressable, View } from "react-native";
import { FileText, Pause, Play } from "lucide-react-native";
import { T } from "@/components/ui";
import { attachmentUrl, fileSize, type Attachment } from "@/lib/api";
import { fixed } from "@/lib/theme";

function Voice({ a, token, mine }: { a: Attachment; token: string | null; mine: boolean }) {
  const player = useAudioPlayer({ uri: attachmentUrl(a.id), headers: token ? { authorization: `Bearer ${token}` } : undefined });
  const status = useAudioPlayerStatus(player);
  const total = (status.duration || (a.durationMs ?? 0) / 1000) || 0;
  const label = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const color = mine ? fixed.onAccent : undefined;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minWidth: 190 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? "Pause voice message" : "Play voice message"}
        onPress={() => {
          if (status.playing) player.pause();
          else {
            if (total && status.currentTime >= total - 0.1) player.seekTo(0);
            player.play();
          }
        }}
        style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.22)" }}
      >
        {status.playing ? <Pause size={18} color={color ?? "#fff"} /> : <Play size={18} color={color ?? "#fff"} />}
      </Pressable>
      <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.25)" }}>
        <View style={{ width: `${total ? Math.min(100, (status.currentTime / total) * 100) : 0}%`, height: 4, borderRadius: 2, backgroundColor: color ?? "#fff" }} />
      </View>
      <T size={12} style={{ color }}>
        {label(status.playing || status.currentTime ? status.currentTime : total)}
      </T>
    </View>
  );
}

/** Photo preview, voice-note player, or a tappable file card for one message attachment. */
export function AttachmentView({ a, token, mine }: { a: Attachment; token: string | null; mine: boolean }) {
  const [busy, setBusy] = useState(false);
  const headers = token ? { authorization: `Bearer ${token}` } : undefined;

  if (/^image\/(jpeg|png|gif|webp)$/.test(a.mime)) {
    return <Image source={{ uri: attachmentUrl(a.id), headers }} accessibilityLabel={a.name} style={{ width: 220, height: 220, borderRadius: 14, marginBottom: 4, backgroundColor: "rgba(255,255,255,0.1)" }} resizeMode="cover" />;
  }
  if (a.mime.startsWith("audio/")) return <Voice a={a} token={token} mine={mine} />;

  async function open() {
    setBusy(true);
    try {
      const dest = new File(Paths.cache, a.name.replace(/[^\w.\- ]/g, "_"));
      if (dest.exists) dest.delete();
      const file = await File.downloadFileAsync(attachmentUrl(a.id), dest, { headers });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri);
      else Alert.alert("Downloaded", file.uri);
    } catch {
      Alert.alert("Couldn't open the file", "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Pressable accessibilityRole="button" onPress={open} disabled={busy} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4, minWidth: 180 }}>
      <FileText size={26} color={mine ? fixed.onAccent : "#9fb1ff"} />
      <View style={{ flex: 1 }}>
        <T semi numberOfLines={1} style={mine ? { color: fixed.onAccent } : undefined}>
          {a.name}
        </T>
        <T size={12} style={mine ? { color: fixed.onAccent, opacity: 0.8 } : { opacity: 0.6 }}>
          {busy ? "Downloading…" : fileSize(a.size)}
        </T>
      </View>
    </Pressable>
  );
}
