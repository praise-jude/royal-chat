import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { ArrowLeft, Users } from "lucide-react-native";
import { Avatar, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { chats } from "@/lib/data";
import { fixed, useTheme } from "@/lib/theme";

export default function NewChat() {
  const router = useRouter();
  const { colors } = useTheme();
  const [query, setQuery] = useState("");

  // Contacts sectioned by first letter; the group chat is not a person.
  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const people = chats
      .map((c) => c.contact)
      .filter((c) => c.id !== "design" && c.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    const map = new Map<string, typeof people>();
    for (const p of people) map.set(p.name[0].toUpperCase(), [...(map.get(p.name[0].toUpperCase()) ?? []), p]);
    return [...map.entries()];
  }, [query]);

  return (
    <Screen>
      <Header
        title="New chat"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ padding: 12 }}>
          <TextInput
            accessibilityLabel="Search contacts"
            value={query}
            onChangeText={setQuery}
            placeholder="Search contacts"
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            style={inputStyle(colors)}
          />
        </View>
        {["New group", "New community"].map((label) => (
          <Row key={label} disabled>
            <Users size={22} color={colors.accentText} />
            <T semi accent>
              {label}
            </T>
            <T muted size={12}>
              coming soon
            </T>
          </Row>
        ))}
        {sections.map(([letter, people]) => (
          <View key={letter}>
            <T heavy size={13} muted style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
              {letter}
            </T>
            {people.map((p) => (
              <Row key={p.id} onPress={() => router.replace(`/chat/${p.id}`)}>
                <Avatar initials={p.initials} tone={p.tone} size={40} />
                <T semi>{p.name}</T>
              </Row>
            ))}
          </View>
        ))}
        {sections.length === 0 && (
          <T muted style={{ padding: 16 }}>
            No contacts match “{query}”.
          </T>
        )}
      </ScrollView>
    </Screen>
  );
}
