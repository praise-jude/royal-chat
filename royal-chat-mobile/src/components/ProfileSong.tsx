import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Pause, Play } from "lucide-react-native";
import { Pressable } from "react-native";
import { T } from "@/components/ui";
import { API_URL } from "@/lib/api";

/** A member's profile song with a clear play / pause button. */
export default function ProfileSong({ id, title, token }: { id: string; title: string; token: string | null }) {
  const player = useAudioPlayer({ uri: `${API_URL}/api/users/${id}/music`, headers: token ? { authorization: `Bearer ${token}` } : undefined });
  const status = useAudioPlayerStatus(player);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? "Pause song" : "Play song"} onPress={() => (status.playing ? player.pause() : player.play())} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)" }}>
      {status.playing ? <Pause size={22} color="#fff" /> : <Play size={22} color="#fff" />}
      <T semi style={{ flex: 1 }}>
        🎵 {title}
      </T>
      <T muted size={12}>
        {status.playing ? "Playing…" : "Tap to play"}
      </T>
    </Pressable>
  );
}
