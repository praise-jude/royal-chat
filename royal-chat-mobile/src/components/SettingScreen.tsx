import { useToastState } from "@/lib/toast";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ScrollView, Switch, View } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { Header, IconButton, Screen, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

export type FullMe = {
  id: string;
  username: string;
  displayName: string;
  about: string;
  birthday: string;
  gender: string;
  showBirthday: boolean;
  language: string;
  premium: boolean;
  isAdmin?: boolean;
  premiumUntil: string | null;
  settings: { sounds: boolean; previews: boolean; muteAll: boolean; quietOn: boolean; quietFrom: string; quietTo: string; tzOffset: number; fontSize: "small" | "normal" | "large" };
  autoReply: { mode: string; text: string; rules: { when: string; reply: string }[] };
};

/** Loads my full profile and a save() that PATCHes it. */
export function useFullMe() {
  const { token } = useSession();
  const [me, setMe] = useState<FullMe | null>(null);
  const [msg, setMsg] = useToastState();
  useEffect(() => {
    api<{ user: FullMe }>("/me", { token })
      .then((r) => setMe(r.user))
      .catch(() => {});
  }, [token]);
  const save = useCallback(
    async (patch: Record<string, unknown>, ok = "Saved.") => {
      setMsg("");
      try {
        const r = await api<{ user: FullMe }>("/me", { token, method: "PATCH", body: patch });
        setMe(r.user);
        setMsg(ok);
        return true;
      } catch (e) {
        setMsg((e as Error).message);
        return false;
      }
    },
    [token],
  );
  return { me, msg, save };
}

export function SettingScreen({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Screen>
      <Header
        title={title}
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </Screen>
  );
}

export function ToggleRow({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T semi>{label}</T>
        {sub ? (
          <T muted size={12}>
            {sub}
          </T>
        ) : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    </View>
  );
}
