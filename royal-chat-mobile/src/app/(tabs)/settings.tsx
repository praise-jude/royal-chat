import { useRouter } from "expo-router";
import type { ComponentType } from "react";
import { ScrollView, Switch, View } from "react-native";
import { Bell, Briefcase, ChevronRight, Lock, Moon, Palette, Sparkles, Wallet } from "lucide-react-native";
import { Avatar, Row, Screen, Header, T } from "@/components/ui";
import { avatarUrl, initials } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export default function SettingsTab() {
  const router = useRouter();
  const { colors, mode, setMode } = useTheme();
  const { me, token, signOut } = useSession();

  const items: { label: string; Icon: IconType; onPress?: () => void; soon?: boolean }[] = [
    { label: "Profile & encryption key", Icon: Lock, onPress: () => router.push("/profile") },
    { label: "Chats & theme", Icon: Palette, soon: true },
    { label: "Notifications", Icon: Bell, soon: true },
    { label: "Royal AI", Icon: Sparkles, onPress: () => router.push("/ai") },
    { label: "Royal Business", Icon: Briefcase, soon: true },
    { label: "Royal Pay", Icon: Wallet, soon: true },
  ];

  return (
    <Screen>
      <Header title="Settings" />
      <ScrollView>
        <Row onPress={() => router.push("/profile")}>
          <Avatar initials={initials(me?.displayName ?? "")} size={56} photo={me?.avatarV ? { uri: avatarUrl(me.id, me.avatarV), token } : null} />
          <View style={{ flex: 1 }}>
            <T heavy size={17}>
              {me?.displayName}
            </T>
            <T muted size={13}>
              @{me?.username}
            </T>
          </View>
          <ChevronRight size={20} color={colors.muted} />
        </Row>

        {items.map(({ label, Icon, onPress, soon }) => (
          <Row key={label} onPress={onPress} disabled={soon}>
            <Icon size={22} color={colors.text} strokeWidth={1.8} />
            <T semi style={{ flex: 1 }}>
              {label}
            </T>
            {soon ? (
              <T muted size={12}>
                coming soon
              </T>
            ) : (
              <ChevronRight size={20} color={colors.muted} />
            )}
          </Row>
        ))}

        <Row>
          <Moon size={22} color={colors.text} strokeWidth={1.8} />
          <T semi style={{ flex: 1 }}>
            Dark mode
          </T>
          <Switch
            accessibilityLabel="Dark mode"
            value={mode === "dark"}
            onValueChange={(v) => setMode(v ? "dark" : "light")}
            trackColor={{ true: fixed.accent, false: colors.divider }}
          />
        </Row>

        <View style={{ height: 1, backgroundColor: colors.divider, marginTop: 8 }} />
        <Row
          onPress={async () => {
            await signOut();
            router.replace("/welcome");
          }}
        >
          <T semi accent>
            Log out
          </T>
        </Row>
      </ScrollView>
    </Screen>
  );
}
