import { Tabs } from "expo-router/js-tabs";
import { CircleDashed, House, MessageSquare, Phone, Radio, Settings, Users } from "lucide-react-native";
import { font, useTheme } from "@/lib/theme";

export default function TabsLayout() {
  const { colors } = useTheme();
  const icon =
    (Icon: typeof Phone) =>
    ({ color }: { color: unknown }) => <Icon size={22} color={color as string} strokeWidth={1.8} />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: font.semi, fontSize: 11 },
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.divider, borderTopWidth: 1 },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Home", tabBarIcon: icon(House) }} />
      <Tabs.Screen name="chats" options={{ title: "Chats", tabBarIcon: icon(MessageSquare) }} />
      <Tabs.Screen name="live" options={{ title: "Live", tabBarIcon: icon(Radio) }} />
      <Tabs.Screen name="calls" options={{ title: "Calls", tabBarIcon: icon(Phone) }} />
      <Tabs.Screen name="communities" options={{ title: "Communities", href: null, tabBarIcon: icon(Users) }} />
      <Tabs.Screen name="updates" options={{ title: "Updates", tabBarIcon: icon(CircleDashed) }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon(Settings) }} />
    </Tabs>
  );
}
