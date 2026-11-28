import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Megaphone, Plus } from "lucide-react-native";
import { Avatar, Header, Row, Screen, T } from "@/components/ui";
import { channels, statuses } from "@/lib/data";
import { fixed, useTheme } from "@/lib/theme";

function SectionLabel({ children }: { children: string }) {
  return (
    <T heavy size={13} style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>
      {children}
    </T>
  );
}

export default function Updates() {
  const { colors } = useTheme();
  const [seen, setSeen] = useState<Set<string>>(() => new Set(statuses.filter((s) => s.viewed).map((s) => s.id)));

  return (
    <Screen>
      <Header title="Updates" />
      <ScrollView>
        <SectionLabel>Status</SectionLabel>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingBottom: 16 }}
          style={{ borderBottomWidth: 1, borderBottomColor: colors.divider, flexGrow: 0 }}
        >
          <View style={{ alignItems: "center", gap: 6, paddingTop: 6 }}>
            <View
              style={{
                width: 62,
                height: 62,
                borderRadius: 31,
                borderWidth: 2,
                borderStyle: "dashed",
                borderColor: fixed.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus size={24} color={colors.accentText} />
            </View>
            <T size={12}>My status</T>
          </View>
          {statuses.map((s) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={`${s.name}'s status, ${seen.has(s.id) ? "viewed" : "new"}`}
              onPress={() => setSeen((prev) => new Set(prev).add(s.id))}
              style={{ alignItems: "center", gap: 6 }}
            >
              <Avatar initials={s.initials} tone={s.tone} size={56} ring={seen.has(s.id) ? "seen" : "new"} />
              <T size={12}>{s.name}</T>
            </Pressable>
          ))}
        </ScrollView>

        <SectionLabel>Channels</SectionLabel>
        {channels.map((c) => (
          <Row key={c.id}>
            <Avatar tone="alt" size={46}>
              <Megaphone size={20} color={fixed.tones.alt.fg} />
            </Avatar>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                <T semi numberOfLines={1} style={{ flexShrink: 1 }}>
                  {c.title}
                </T>
                <T muted size={11}>
                  {c.time}
                </T>
              </View>
              <T muted size={13} numberOfLines={1}>
                {c.latest}
              </T>
            </View>
          </Row>
        ))}
      </ScrollView>
    </Screen>
  );
}
