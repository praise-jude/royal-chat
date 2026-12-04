import { useToastState } from "@/lib/toast";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import VerifiedBadge from "@/components/VerifiedBadge";
import { Avatar, Button, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { API_URL, ApiError, api, avatarUrl, initials } from "@/lib/api";
import { recoveryCode, resetKey, restoreKey } from "@/lib/e2e";
import { useKeys } from "@/lib/keys";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";
import { WALLPAPERS, setWallpaper, useWallpaper } from "@/lib/wallpaper";

/** Edit my name, "about" line and photo, and manage my encryption key. */
export default function Profile() {
  const router = useRouter();
  const { colors } = useTheme();
  const { me, token, refreshMe } = useSession();
  const keys = useKeys();
  const [name, setName] = useState(me?.displayName ?? "");
  const [about, setAbout] = useState(me?.about ?? "");
  const [username, setUsername] = useState(me?.username ?? "");
  const [birthday, setBirthday] = useState("");
  const [gender, setGender] = useState("");
  const [msg, setMsg] = useToastState();
  const [code, setCode] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const wallpaper = useWallpaper();
  const setPrivacy = (patch: { readReceipts?: boolean; showLastSeen?: boolean; findable?: boolean }) =>
    api("/me", { token, method: "PATCH", body: patch })
      .then(refreshMe)
      .catch((e) => setMsg((e as Error).message));

  useEffect(() => {
    void refreshMe();
    api<{ user: { birthday?: string; gender?: string } }>("/me", { token })
      .then((r) => {
        setBirthday(r.user.birthday ?? "");
        setGender(r.user.gender ?? "");
      })
      .catch(() => {});
  }, [refreshMe, token]);

  async function save() {
    try {
      await api("/me", { token, method: "PATCH", body: { displayName: name, about, username, birthday, gender } });
      await refreshMe();
      setMsg("Saved.");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function changePhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setMsg("Allow photo access in Settings to choose a profile photo.");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6, allowsEditing: true, aspect: [1, 1] });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    try {
      const blob = await (await fetch(a.uri)).blob();
      const type = a.mimeType === "image/png" || a.mimeType === "image/webp" ? a.mimeType : "image/jpeg";
      const res = await fetch(`${API_URL}/api/me/avatar`, { method: "PUT", headers: { "content-type": type, authorization: `Bearer ${token}` }, body: blob });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError((d as { error?: string }).error ?? "Upload failed.", res.status);
      await refreshMe();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <Screen>
      <Header
        title="Profile"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", gap: 10 }}>
          <Avatar initials={initials(me?.displayName ?? "")} size={96} photo={me?.avatarV ? { uri: avatarUrl(me.id, me.avatarV), token } : null} />
          {me?.verified ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <VerifiedBadge />
              <T semi>Verified account</T>
            </View>
          ) : null}
          <Button kind="secondary" label="Change photo" onPress={changePhoto} />
          {me?.avatarV ? <Button kind="secondary" label="Remove photo" onPress={() => api("/me/avatar", { token, method: "DELETE" }).then(refreshMe).catch(() => {})} /> : null}
        </View>
        <T muted size={12}>
          Name
        </T>
        <TextInput accessibilityLabel="Name" value={name} onChangeText={setName} maxLength={60} placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
        <T muted size={12}>
          About
        </T>
        <TextInput accessibilityLabel="About" value={about} onChangeText={setAbout} maxLength={140} placeholder="Hey there! I am using Royal Chat." placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
        <T muted size={12}>
          Username
        </T>
        <TextInput accessibilityLabel="Username" value={username} onChangeText={(v) => setUsername(v.toLowerCase().replace(/^@/, ""))} maxLength={30} autoCapitalize="none" autoCorrect={false} placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
        <T muted size={12}>
          {/^u[0-9a-f]{10}$/.test(me?.username ?? "") ? "Pick a username so friends can find you and start a chat with you." : "People find you and start chats by searching this."}
        </T>
        <T muted size={12}>
          Birthday (YYYY-MM-DD)
        </T>
        <TextInput accessibilityLabel="Birthday" value={birthday} onChangeText={setBirthday} maxLength={10} keyboardType="numbers-and-punctuation" placeholder="1995-08-21" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
        <T muted size={12}>
          Gender
        </T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[
            ["male", "♂ Male"],
            ["female", "♀ Female"],
          ].map(([v, l]) => (
            <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: gender === v }} onPress={() => setGender(gender === v ? "" : v)} style={{ flex: 1, padding: 12, borderRadius: 14, alignItems: "center", borderWidth: 1, borderColor: gender === v ? "#6f86ff" : colors.divider, backgroundColor: gender === v ? "rgba(111,134,255,0.25)" : undefined }}>
              <T semi>{l}</T>
            </Pressable>
          ))}
        </View>
        <Button label="Save" disabled={!name.trim()} onPress={save} />
        {msg ? <T>{msg}</T> : null}

        <T heavy size={17} style={{ marginTop: 16 }}>
          Privacy
        </T>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T semi>Read receipts</T>
            <T muted size={12}>
              Turn off and you won&apos;t send blue ticks either.
            </T>
          </View>
          <Switch accessibilityLabel="Read receipts" value={me?.readReceipts !== false} onValueChange={(v) => setPrivacy({ readReceipts: v })} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T semi>Show last seen &amp; online</T>
            <T muted size={12}>
              Turn off to hide it from everyone.
            </T>
          </View>
          <Switch accessibilityLabel="Show last seen" value={me?.showLastSeen !== false} onValueChange={(v) => setPrivacy({ showLastSeen: v })} />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T semi>Find me by phone or email</T>
            <T muted size={12}>
              People who know your exact number or email can find you.
            </T>
          </View>
          <Switch accessibilityLabel="Find me by phone or email" value={me?.findable !== false} onValueChange={(v) => setPrivacy({ findable: v })} />
        </View>

        <T heavy size={17} style={{ marginTop: 16 }}>
          Chat background
        </T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {WALLPAPERS.map((w) => (
            <Pressable key={w.id} accessibilityRole="button" accessibilityLabel={`${w.label} background`} accessibilityState={{ selected: wallpaper.id === w.id }} onPress={() => setWallpaper(w.id)}>
              <LinearGradient colors={[...w.colors]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 76, height: 100, borderRadius: 14, borderWidth: 2, borderColor: wallpaper.id === w.id ? "#8fa2ff" : "transparent", justifyContent: "flex-end", padding: 4 }}>
                <T size={11} style={{ color: "#fff", textAlign: "center" }}>
                  {w.label}
                </T>
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        <T heavy size={17} style={{ marginTop: 16 }}>
          Encryption key
        </T>
        {keys.state === "ready" ? (
          <>
            <T muted size={13}>
              Secure chats are locked with a key that lives only on this phone. Save your recovery code somewhere safe so you can open them on a new phone.
            </T>
            <Button kind="secondary" label={shown ? "Hide recovery code" : "Show recovery code"} onPress={async () => setShown(shown ? null : await recoveryCode(me!.id))} />
            {shown ? (
              <Text selectable style={{ color: colors.text }}>
                {shown}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <T style={{ color: "#ff6b7a" }}>This phone doesn’t have your encryption key. Paste your recovery code to open your secure chats.</T>
            <TextInput accessibilityLabel="Recovery code" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="Recovery code" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
            <Button
              label="Restore key"
              disabled={!code.trim()}
              onPress={() =>
                restoreKey(me!.id, token!, code)
                  .then((s) => {
                    keys.setState(s);
                    setMsg("Key restored.");
                  })
                  .catch((e) => setMsg((e as Error).message))
              }
            />
            <Button
              kind="secondary"
              label="I lost my code — start a new key"
              onPress={() =>
                Alert.alert("Make a new key?", "Secure chats made with your old key will stay locked forever.", [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Start new key",
                    style: "destructive",
                    onPress: () =>
                      resetKey(me!.id, token!)
                        .then(() => {
                          keys.setState("ready");
                          setMsg("New key created.");
                        })
                        .catch((e) => setMsg((e as Error).message)),
                  },
                ])
              }
            />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
