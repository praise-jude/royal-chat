import { Tabs } from "expo-router/js-tabs";
import { LinearGradient } from "expo-linear-gradient";
import { CircleDashed, Radio } from "lucide-react-native";
import { View } from "react-native";
import OminetIcon from "@/components/OminetIcon";
import type { OminetName } from "@/lib/ominet-icons";
import { fixed, font, useTheme } from "@/lib/theme";

export default function TabsLayout() {
  const { colors, mode } = useTheme();
  // Outline icon in the section's colour; a filled gradient pill once you are there.
  const tab = (title: string, icon: OminetName | typeof Radio, hue: keyof typeof fixed.hues) => {
    const [a, b] = fixed.hues[hue];
    // Live and Updates have no match in the Ominet set yet, so they keep their old outline icons.
    const draw = (color: string, size: number) => {
      if (typeof icon === "string") return <OminetIcon name={icon} size={size} color={color} />;
      const Icon = icon;
      return <Icon size={size} color={color} strokeWidth={1.8} />;
    };
    return {
      title,
      tabBarActiveTintColor: mode === "dark" ? colors.text : a,
      tabBarIcon: ({ focused }: { focused: boolean }) =>
        focused ? (
          <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 46, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" }}>
            {draw(fixed.onAccent, 19)}
          </LinearGradient>
        ) : (
          <View style={{ width: 46, height: 28, alignItems: "center", justifyContent: "center" }}>
            {draw(a, 22)}
          </View>
        ),
    };
  };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: font.semi, fontSize: 11 },
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.divider, borderTopWidth: 1 },
      }}
    >
      <Tabs.Screen name="home" options={tab("Home", "home", "home")} />
      <Tabs.Screen name="chats" options={tab("Chats", "comment", "chats")} />
      <Tabs.Screen name="live" options={tab("Live", Radio, "live")} />
      <Tabs.Screen name="calls" options={tab("Calls", "call", "calls")} />
      <Tabs.Screen name="communities" options={{ ...tab("Communities", "community", "communities"), href: null }} />
      <Tabs.Screen name="updates" options={tab("Updates", CircleDashed, "updates")} />
      <Tabs.Screen name="settings" options={tab("Settings", "settings", "settings")} />
    </Tabs>
  );
}
