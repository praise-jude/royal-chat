import { FlatList, View } from "react-native";
import { Phone, PhoneMissed, Video } from "lucide-react-native";
import { Avatar, Header, IconButton, Row, Screen, T } from "@/components/ui";
import { calls } from "@/lib/data";
import { useTheme } from "@/lib/theme";

export default function Calls() {
  const { colors } = useTheme();
  return (
    <Screen>
      <Header
        title="Calls"
        right={
          <IconButton label="New call (coming soon)" disabled>
            <Phone size={22} color={colors.accentText} strokeWidth={1.8} />
          </IconButton>
        }
      />
      <FlatList
        data={calls}
        keyExtractor={(c) => c.id}
        renderItem={({ item: c }) => (
          <Row>
            <Avatar initials={c.initials} tone={c.tone} size={46} />
            <View style={{ flex: 1 }}>
              <T semi>{c.name}</T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {c.missed && <PhoneMissed size={13} color={colors.accentText} />}
                <T size={13} accent={c.missed} muted={!c.missed}>
                  {c.detail} · {c.when}
                </T>
              </View>
            </View>
            {c.video ? (
              <Video size={20} color={colors.muted} strokeWidth={1.8} />
            ) : (
              <Phone size={20} color={colors.muted} strokeWidth={1.8} />
            )}
          </Row>
        )}
      />
    </Screen>
  );
}
