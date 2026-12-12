import { useRouter } from "expo-router";
import { useEffect, useState, type ComponentType } from "react";
import { ScrollView, Switch, View } from "react-native";
import { Award, Music2, Megaphone, LockKeyhole, Bell, BookUser, ImagePlus, ShieldCheck, Briefcase, CalendarClock, ChevronRight, Crown, Globe, Lock, Moon, Palette, Phone, Reply, Share2, Sparkles, UserPlus, Users, UserCog, Wallet } from "lucide-react-native";
import { Avatar, IconTile, Row, Screen, Header, T } from "@/components/ui";
import { api, avatarUrl, initials } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export default function SettingsTab() {
  const router = useRouter();
  const { colors, mode, setMode } = useTheme();
  const { me, token, signOut } = useSession();
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    api<{ user: { isAdmin?: boolean } }>("/me", { token })
      .then((r) => setIsAdmin(!!r.user.isAdmin))
      .catch(() => {});
  }, [token]);

  const items: { label: string; Icon: IconType; hue: keyof typeof fixed.hues; onPress?: () => void; soon?: boolean }[] = [
    { label: "Edit info & encryption key", Icon: UserCog, hue: "settings" as const, onPress: () => router.push("/profile") },
    { label: "Friends & followers", Icon: UserPlus, hue: "calls" as const, onPress: () => router.push("/friends") },
    { label: "Followers & features (unlocks)", Icon: Award, hue: "gold" as const, onPress: () => router.push("/features") },
    { label: "My pictures & song", Icon: ImagePlus, hue: "updates" as const, onPress: () => router.push("/my-media") },
    { label: "Broadcast lists", Icon: Megaphone, hue: "communities" as const, onPress: () => router.push("/broadcast") },
    { label: "Chat lock (PIN)", Icon: LockKeyhole, hue: "ai" as const, onPress: () => router.push("/chat-lock") },
    { label: "Contacts", Icon: BookUser, hue: "music" as const, onPress: () => router.push("/contacts") },
    { label: "Notifications", Icon: Bell, hue: "live" as const, onPress: () => router.push("/notifications") },
    { label: "Language", Icon: Globe, hue: "music" as const, onPress: () => router.push("/language") },
    { label: "Accounts", Icon: Lock, hue: "ai" as const, onPress: () => router.push("/accounts") },
    { label: "Royal Premium", Icon: Crown, hue: "gold" as const, onPress: () => router.push("/premium") },
    { label: "Auto-reply (AI chat automation)", Icon: Reply, hue: "chats" as const, onPress: () => router.push("/auto-reply") },
    { label: "Invite friends", Icon: Share2, hue: "calls" as const, onPress: () => router.push("/invite") },
    { label: "Scheduled messages", Icon: CalendarClock, hue: "music" as const, onPress: () => router.push("/scheduled") },
    { label: "Calls", Icon: Phone, hue: "calls" as const, onPress: () => router.push("/(tabs)/calls") },
    { label: "Communities", Icon: Users, hue: "communities" as const, onPress: () => router.push("/(tabs)/communities") },
    { label: "Creator earnings & supporters", Icon: Wallet, hue: "gold" as const, onPress: () => router.push("/earnings") },
    { label: "Royal Radio & music library", Icon: Music2, hue: "music" as const, onPress: () => router.push("/radio") },
    { label: "Royal AI", Icon: Sparkles, hue: "ai" as const, onPress: () => router.push("/ai") },
    { label: "Chat background & theme", Icon: Palette, hue: "updates" as const, onPress: () => router.push("/profile") },
    { label: "Royal Business", Icon: Briefcase, hue: "home" as const, onPress: () => router.push("/business") },
    ...(isAdmin ? [{ label: "Admin control center", Icon: ShieldCheck, hue: "live" as const, onPress: () => router.push("/admin") }] : []),
    { label: "Royal Pay", Icon: Wallet, hue: "gold" as const, soon: true },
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

        {items.map(({ label, Icon, hue, onPress, soon }) => (
          <Row key={label} onPress={onPress} disabled={soon}>
            <IconTile Icon={Icon} hue={hue} />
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
          <IconTile Icon={Moon} hue="settings" />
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
