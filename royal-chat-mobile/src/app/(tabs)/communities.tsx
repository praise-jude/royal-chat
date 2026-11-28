import { ScrollView, View } from "react-native";
import { Plus } from "lucide-react-native";
import { Header, IconButton, Screen, T } from "@/components/ui";
import { communities } from "@/lib/data";
import { useTheme } from "@/lib/theme";

export default function Communities() {
  const { colors } = useTheme();
  return (
    <Screen>
      <Header
        title="Communities"
        right={
          <IconButton label="New community (coming soon)" disabled>
            <Plus size={22} color={colors.accentText} strokeWidth={1.8} />
          </IconButton>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {communities.map((c) => (
          <View
            key={c.id}
            style={{ padding: 18, gap: 4, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider }}
          >
            <T semi accent size={12} style={{ textTransform: "uppercase", letterSpacing: 0.5 }}>
              {c.kicker}
            </T>
            <T heavy size={19}>
              {c.title}
            </T>
            <T muted>{c.meta}</T>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
