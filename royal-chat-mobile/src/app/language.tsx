import { Pressable } from "react-native";
import { SettingScreen, useFullMe } from "@/components/SettingScreen";
import { T } from "@/components/ui";
import { useTheme } from "@/lib/theme";

const LANGS = [
  ["en", "English"],
  ["fr", "Français"],
  ["es", "Español"],
  ["pt", "Português"],
  ["ha", "Hausa"],
  ["yo", "Yorùbá"],
  ["ig", "Igbo"],
  ["pcm", "Naijá Pidgin"],
];

/** Language: saved on your account (the website menus follow it). */
export default function Language() {
  const { colors } = useTheme();
  const { me, msg, save } = useFullMe();
  return (
    <SettingScreen title="Language">
      <T muted size={13}>
        Your language is saved on your account. The website menus change language now; the phone app menus are being translated.
      </T>
      {LANGS.map(([code, name]) => (
        <Pressable key={code} accessibilityRole="radio" accessibilityState={{ selected: me?.language === code }} onPress={() => void save({ language: code }, "Language changed.")} style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: me?.language === code ? "#6f86ff" : colors.divider, backgroundColor: me?.language === code ? "rgba(111,134,255,0.2)" : undefined }}>
          <T semi>
            {name} {me?.language === code ? "✓" : ""}
          </T>
        </Pressable>
      ))}
      {msg ? <T>{msg}</T> : null}
    </SettingScreen>
  );
}
