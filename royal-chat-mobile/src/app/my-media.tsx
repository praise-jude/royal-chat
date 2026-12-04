import { useToastState } from "@/lib/toast";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useState } from "react";
import { Alert, Image, Pressable, View } from "react-native";
import ProfileSong from "@/components/ProfileSong";
import { SettingScreen } from "@/components/SettingScreen";
import { Button, T } from "@/components/ui";
import { API_URL, api, putFile, type PublicProfile } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

/** My profile pictures (up to 12) and profile song. Some accounts need a number of followers first. */
export default function MyMedia() {
  const { me, token } = useSession();
  const { colors } = useTheme();
  const [p, setP] = useState<PublicProfile | null>(null);
  const [msg, setMsg] = useToastState();
  const load = useCallback(() => {
    if (!me) return;
    api<PublicProfile>(`/users/${me.id}/profile`, { token })
      .then(setP)
      .catch(() => {});
  }, [me, token]);
  useEffect(load, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  async function addPicture() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setMsg("Allow photo access in Settings to add pictures.");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    const type = a.mimeType === "image/png" || a.mimeType === "image/webp" ? a.mimeType : "image/jpeg";
    await run(() => putFile("/me/gallery", "POST", a.uri, type, token), "Picture saved ✓");
  }
  async function pickSong() {
    const r = await DocumentPicker.getDocumentAsync({ type: "audio/*", copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    await run(() => putFile("/me/music", "PUT", a.uri, a.mimeType ?? "audio/mpeg", token, { "x-title": encodeURIComponent(a.name) }), "Profile song saved ✓");
  }

  return (
    <SettingScreen title="My pictures & song">
      {msg ? <T size={13}>{msg}</T> : null}
      <T heavy>Pictures ({p?.gallery.length ?? 0}/12)</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {p?.gallery.map((g) => (
          <Pressable key={g.id} accessibilityRole="button" accessibilityLabel="Remove picture" onPress={() =>
              Alert.alert("This picture", undefined, [
                { text: "Use as my profile picture", onPress: () => void run(() => api(`/me/gallery/${g.id}`, { token, body: {} }), "Saved as your profile picture ✓") },
                { text: "Remove picture", style: "destructive", onPress: () => void run(() => api(`/me/gallery/${g.id}`, { token, method: "DELETE" }), "Picture removed.") },
                { text: "Cancel", style: "cancel" },
              ])
            }>
            <Image source={{ uri: `${API_URL}/api/gallery/${g.id}`, headers: { authorization: `Bearer ${token}` } }} style={{ width: 100, height: 100, borderRadius: 14, backgroundColor: colors.surface }} />
          </Pressable>
        ))}
      </View>
      <T muted size={12}>
        Pictures are saved as soon as you add them. Tap a picture to use it as your profile picture or to remove it.
      </T>
      <Button label="Add a picture" onPress={addPicture} />

      <T heavy style={{ marginTop: 12 }}>
        Profile song
      </T>
      {p?.music && me ? <ProfileSong key={p.music.title} id={me.id} title={p.music.title} token={token} /> : <T muted>No song yet. MP3, M4A, AAC, OGG or WAV up to 8 MB.</T>}
      <Button label={p?.music ? "Change song" : "Choose a song"} onPress={pickSong} />
      {p?.music ? <Button kind="secondary" label="Remove song" onPress={() => run(() => api("/me/music", { token, method: "DELETE" }), "Song removed.")} /> : null}
    </SettingScreen>
  );
}
